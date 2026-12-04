// Caixa de entrada do DeepNux: o celular manda, o computador baixa e apaga. Só a conta do administrador.
//   GET    /entrada                          → { itens:[{id,nome,tipo,bytes,criado}], usado, cota, maxArquivo, parte }
//   POST   /entrada/itens {nome,tipo,bytes}  → { id, parte }          tipo: texto | link | arquivo
//   PUT    /entrada/itens/<id>/parte/<n>     → corpo = bytes da parte n (1, 2, 3…)
//   POST   /entrada/itens/<id>/concluir      → { ok }
//   GET    /entrada/itens/<id>/parte/<n>     → bytes da parte n
//   DELETE /entrada/itens/<id>
// O arquivo mora no D1 (o mesmo banco das contas e lojas): por isso os limites são pequenos e tudo vence em 7 dias.
import { ErroId, validarSessao } from "../id/conta.js";
import { ehAdmin } from "../dev/admin.js";

export const MAX_ARQUIVO = 25 * 1024 ** 2;
export const COTA = 100 * 1024 ** 2;
export const MAX_ITENS = 50;
export const PARTE = 1024 ** 2; // pequena para caber no tempo de processamento do Worker
const CH = 256 * 1024; // pedaço guardado por linha (o D1 aceita até 2 MB por linha)
export const VALIDADE_MS = 7 * 86400000;
const PELA_METADE_MS = 86400000;
const TIPOS = ["texto", "link", "arquivo"];

export const ehRotaEntrada = (c) => c === "/entrada" || c.startsWith("/entrada/");
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,PUT,POST,DELETE,OPTIONS" };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS } });

/** Só o nome, sem caminho nem caractere de controle ou que inverte o texto (disfarça a extensão). */
export function limparNome(n) {
  const s = String(n ?? "").split(/[\/\\]/).pop().replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/^[.\s]+|\s+$/g, "");
  if (s.length <= 100) return s;
  const ext = /\.[A-Za-z0-9]{1,10}$/.exec(s)?.[0] ?? "";
  return s.slice(0, 100 - ext.length) + ext;
}

function paraBase64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return btoa(s);
}
const deBase64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

async function apagarItem(db, id) {
  await db.prepare("DELETE FROM entrada_pedacos WHERE item = ?").bind(id).run();
  await db.prepare("DELETE FROM entrada_itens WHERE id = ?").bind(id).run();
}
export async function limparEntrada(env, agora = Date.now()) {
  const r = await env.DB.prepare("SELECT id FROM entrada_itens WHERE criado < ? OR (pronto = 0 AND criado < ?)").bind(agora - VALIDADE_MS, agora - PELA_METADE_MS).all();
  for (const x of r.results) await apagarItem(env.DB, x.id);
  // parte que chegou depois de o item ser apagado não pode ficar guardada
  await env.DB.prepare("DELETE FROM entrada_pedacos WHERE item NOT IN (SELECT id FROM entrada_itens)").run();
}

export async function tratarEntrada(req, env, url, caminho, agora = Date.now()) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    const { usuario } = await validarSessao(env, req, { agora });
    if (!ehAdmin(env, usuario.email)) throw new ErroId(403, "entrada_restrita", "A Caixa de entrada está liberada só para a conta do dono.");
    const db = env.DB, u = usuario.id;

    if (caminho === "/entrada" && req.method === "GET") {
      await limparEntrada(env, agora);
      const r = await db.prepare("SELECT id, nome, tipo, bytes, pronto, criado FROM entrada_itens WHERE usuario = ? ORDER BY criado DESC").bind(u).all();
      return json({
        itens: r.results.filter((i) => i.pronto).map(({ pronto, ...i }) => i),
        usado: r.results.reduce((a, i) => a + Number(i.bytes), 0), cota: COTA, maxArquivo: MAX_ARQUIVO, parte: PARTE,
      });
    }

    if (caminho === "/entrada/itens" && req.method === "POST") {
      const d = await req.json().catch(() => ({}));
      const nome = limparNome(d?.nome), bytes = Number(d?.bytes);
      if (!nome) throw new ErroId(400, "nome_invalido", "Nome de arquivo inválido.");
      if (!TIPOS.includes(d.tipo)) throw new ErroId(400, "tipo_invalido", "Tipo inválido.");
      if (!Number.isInteger(bytes) || bytes < 1) throw new ErroId(400, "tamanho_invalido", "O arquivo está vazio.");
      if (bytes > MAX_ARQUIVO) throw new ErroId(413, "arquivo_grande", "O limite é de 25 MB por arquivo.");
      await limparEntrada(env, agora);
      const id = crypto.randomUUID().replace(/-/g, "");
      // a fila é conferida no próprio INSERT: dois envios ao mesmo tempo não passam do limite
      const r = await db.prepare(
        "INSERT INTO entrada_itens (id, usuario, nome, tipo, bytes, pronto, criado) SELECT ?, ?, ?, ?, ?, 0, ? WHERE (SELECT COALESCE(SUM(bytes), 0) + ? FROM entrada_itens WHERE usuario = ?) <= ? AND (SELECT COUNT(*) FROM entrada_itens WHERE usuario = ?) < ?",
      ).bind(id, u, nome, d.tipo, bytes, agora, bytes, u, COTA, u, MAX_ITENS).run();
      if (!r.meta.changes) throw new ErroId(413, "caixa_cheia", "A Caixa de entrada está cheia. Baixe no computador o que já foi enviado.");
      return json({ id, parte: PARTE }, 201);
    }

    const m = /^\/entrada\/itens\/([a-f0-9]{32})(\/concluir|\/parte\/(\d{1,3}))?$/.exec(caminho);
    if (m) {
      const [, id, acao, num] = m;
      const item = await db.prepare("SELECT * FROM entrada_itens WHERE id = ? AND usuario = ?").bind(id, u).first();
      if (!item) throw new ErroId(404, "sem_item", "Esse item não está mais na Caixa de entrada.");
      const total = Number(item.bytes), partes = Math.ceil(total / PARTE), n = Number(num);
      if (num !== undefined && (n < 1 || n > partes)) throw new ErroId(400, "parte_invalida", "Parte inválida.");

      if (num !== undefined && req.method === "PUT") {
        if (item.pronto) throw new ErroId(409, "ja_enviado", "Esse envio já terminou.");
        const esperado = n < partes ? PARTE : total - (partes - 1) * PARTE;
        if (Number(req.headers.get("content-length") || 0) > PARTE) throw new ErroId(413, "parte_invalida", "Parte grande demais.");
        const u8 = new Uint8Array(await req.arrayBuffer());
        if (u8.length !== esperado) throw new ErroId(400, "parte_invalida", "A parte chegou incompleta. Tente de novo.");
        const ops = [];
        for (let c = 0; c * CH < u8.length; c++) {
          const f = u8.subarray(c * CH, Math.min(u8.length, (c + 1) * CH));
          ops.push(db.prepare("INSERT OR REPLACE INTO entrada_pedacos (item, n, c, bytes, dados) VALUES (?, ?, ?, ?, ?)").bind(id, n, c, f.length, paraBase64(f)));
        }
        await db.batch(ops);
        return json({ ok: true });
      }
      if (acao === "/concluir" && req.method === "POST") {
        const s = await db.prepare("SELECT COALESCE(SUM(bytes), 0) AS t FROM entrada_pedacos WHERE item = ?").bind(id).first();
        if (Number(s.t) !== total) throw new ErroId(409, "envio_incompleto", "Faltaram partes do arquivo. Envie de novo.");
        await db.prepare("UPDATE entrada_itens SET pronto = 1 WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }
      if (num !== undefined && req.method === "GET") {
        if (!item.pronto) throw new ErroId(409, "envio_incompleto", "Esse envio ainda não terminou.");
        const r = await db.prepare("SELECT dados FROM entrada_pedacos WHERE item = ? AND n = ? ORDER BY c").bind(id, n).all();
        const blocos = r.results.map((x) => deBase64(x.dados));
        return new Response(new Blob(blocos), { headers: { "content-type": "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff", ...CORS } });
      }
      if (!acao && req.method === "DELETE") {
        await apagarItem(db, id);
        return json({ ok: true });
      }
    }
    return json({ error: "não encontrado" }, 404);
  } catch (e) {
    if (e && e.status && e.codigo) return json({ error: e.message, codigo: e.codigo }, e.status);
    console.error("entrada", caminho, e && e.stack ? e.stack : e);
    return json({ error: "erro interno" }, 500);
  }
}
