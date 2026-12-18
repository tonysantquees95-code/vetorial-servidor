// Ponte do Orbit (fase 1): arquivos e área de transferência entre aparelhos da MESMA conta,
// cifrados de ponta a ponta. O servidor só guarda e repassa bytes que não consegue ler.
//   POST   /id/one/orbit/ponte            { chave }                 → liga a ponte neste aparelho (chave pública P-256, SPKI em base64)
//   POST   /id/one/orbit/ponte/aprovar    { dispositivo, envelope } → um aparelho já aprovado entrega a chave da conta, cifrada só para o novo
//   POST   /id/one/orbit/ponte/recusar    { dispositivo }           → recusa o pedido (o aparelho pode pedir de novo)
//   DELETE /id/one/orbit/ponte                                       → desliga a ponte neste aparelho
//   POST   /id/one/orbit/arquivos         { para, bytes }           → { id, parte }  (bytes = tamanho total JÁ cifrado)
//   PUT    /id/one/orbit/arquivos/<id>/<n>                           → corpo = parte n cifrada (1, 2, 3…)
//   GET    /id/one/orbit/arquivos/<id>/<n>                           → bytes da parte n (só quem recebe)
// O envio do arquivo termina com POST /id/one/orbit/envios { para, tipo:"arquivo", conteudo, arquivo }.
// Quem aprova compara o código de 6 números nas duas telas: assim o servidor não consegue trocar a chave.
import { ErroOrbit } from "./orbit-erro.js";

export const PARTE = 1024 * 1024 + 28; // 1 MiB de arquivo + 12 do IV + 16 da etiqueta do AES-GCM
const CH = 256 * 1024; // pedaço guardado por linha (o D1 aceita até 2 MB por linha)
export const MAX_ARQUIVO = 25 * PARTE; // 25 MB de arquivo
export const COTA = 100 * 1024 * 1024; // por conta, somando o que ainda espera ser recebido
export const MAX_ARQUIVOS = 20;
export const VALIDADE_MS = 86_400_000;
const INACABADO_MS = 2 * 3_600_000;
export const MAX_CIFRADO = 70_000; // área de transferência cifrada (base64)
export const MAX_META = 2_000; // nome e tamanho do arquivo, cifrados (base64)
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const ID = /^[a-f0-9]{32}$/;
const APARELHO = /^[a-f0-9]{64}$/;

function deBase64(t) {
  try { return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); } catch { return null; }
}
function paraBase64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return btoa(s);
}
export const ehBase64 = (t, max) => typeof t === "string" && t.length >= 16 && t.length <= max && t.length % 4 === 0 && B64.test(t);

/** Chave pública P-256 em SPKI (base64). Devolve o texto normalizado ou null. */
export async function chaveValida(t) {
  if (!ehBase64(t, 200)) return null;
  const u8 = deBase64(t);
  if (!u8 || u8.length !== 91) return null;
  try {
    await crypto.subtle.importKey("spki", u8, { name: "ECDH", namedCurve: "P-256" }, true, []);
  } catch { return null; }
  return paraBase64(u8);
}

/** Envelope { v:1, de, iv, ct }: só confere o formato, o servidor não consegue abrir. */
export function envelopeValido(t) {
  if (typeof t !== "string" || t.length > 1000) return null;
  let e;
  try { e = JSON.parse(t); } catch { return null; }
  if (!e || e.v !== 1 || !ehBase64(e.de, 200) || !ehBase64(e.iv, 16) || deBase64(e.iv)?.length !== 12 || !ehBase64(e.ct, 200)) return null;
  if (deBase64(e.ct)?.length !== 48) return null; // 32 da chave + 16 da etiqueta
  return JSON.stringify({ v: 1, de: e.de, iv: e.iv, ct: e.ct });
}

const sessaoAberta = "EXISTS (SELECT 1 FROM sessoes s WHERE s.usuario = p.usuario AND s.dispositivo = p.dispositivo AND s.encerrada = 0)";

async function minhaPonte(env, u, eu) {
  return env.DB.prepare("SELECT chave, aprovado, envelope FROM one_ponte WHERE usuario = ? AND dispositivo = ?").bind(u, eu).first();
}
export async function aprovado(env, u, dispositivo) {
  const r = await env.DB.prepare("SELECT 1 AS x FROM one_ponte WHERE usuario = ? AND dispositivo = ? AND aprovado = 1").bind(u, dispositivo).first();
  return !!r;
}

async function apagarArquivo(db, id) {
  await db.prepare("DELETE FROM one_pedacos WHERE arquivo = ?").bind(id).run();
  await db.prepare("DELETE FROM one_arquivos WHERE id = ?").bind(id).run();
}

/** Arquivos vencidos ou que não terminaram de subir; pedaço sem arquivo não fica. */
export async function limparPonte(env, agora = Date.now(), usuario = null) {
  const filtro = usuario ? " AND usuario = ?" : "";
  const extra = usuario ? [usuario] : [];
  const r = await env.DB.prepare(`SELECT id FROM one_arquivos WHERE (criado < ? OR (pronto = 0 AND criado < ?))${filtro}`)
    .bind(agora - VALIDADE_MS, agora - INACABADO_MS, ...extra).all();
  for (const x of r.results || []) await apagarArquivo(env.DB, x.id);
  if (!usuario) await env.DB.prepare("DELETE FROM one_pedacos WHERE arquivo NOT IN (SELECT id FROM one_arquivos)").run();
}

/** Tudo da ponte de um aparelho que saiu do Orbit. */
export async function esquecerAparelho(env, u, dispositivo) {
  await env.DB.prepare("DELETE FROM one_ponte WHERE usuario = ? AND dispositivo = ?").bind(u, dispositivo).run();
  const r = await env.DB.prepare("SELECT id FROM one_arquivos WHERE usuario = ? AND (de = ? OR para = ?)").bind(u, dispositivo, dispositivo).all();
  for (const x of r.results || []) await apagarArquivo(env.DB, x.id);
}

/** O que a presença devolve sobre a ponte. */
export async function estadoDaPonte(env, u, eu) {
  const p = await minhaPonte(env, u, eu);
  const estado = !p ? "desligada" : p.aprovado ? "ligada" : "esperando";
  const r = { estado, chave: p?.chave || null, envelope: p?.aprovado ? p.envelope || null : null, pedidos: [], aparelhos: {} };
  const { results } = await env.DB.prepare(
    `SELECT p.dispositivo, p.chave, p.aprovado, a.nome, a.tipo FROM one_ponte p
       LEFT JOIN one_aparelhos a ON a.usuario = p.usuario AND a.dispositivo = p.dispositivo
      WHERE p.usuario = ? AND ${sessaoAberta}`,
  ).bind(u).all();
  for (const x of results || []) {
    r.aparelhos[x.dispositivo] = x.aprovado ? "ligada" : "esperando";
    if (estado === "ligada" && !x.aprovado && x.dispositivo !== eu) {
      r.pedidos.push({ id: x.dispositivo, nome: x.nome || "Aparelho", tipo: x.tipo || "celular", chave: x.chave });
    }
  }
  return r;
}

async function ligar(env, ctx, d, agora) {
  const u = ctx.usuario.id, eu = ctx.dispositivo;
  const chave = await chaveValida(d?.chave);
  if (!chave) throw new ErroOrbit(400, "chave_invalida", "Chave do aparelho inválida.");
  const atual = await minhaPonte(env, u, eu);
  // o primeiro aparelho (nenhum outro aprovado com sessão aberta) cria a chave da conta e já entra aprovado
  const outro = await env.DB.prepare(
    `SELECT 1 AS x FROM one_ponte p WHERE p.usuario = ? AND p.dispositivo <> ? AND p.aprovado = 1 AND ${sessaoAberta}`,
  ).bind(u, eu).first();
  // mesma chave: nada muda, a não ser que este aparelho esperava e ninguém mais pode aprová-lo
  if (atual && atual.chave === chave && (atual.aprovado || outro)) return { ...(await estadoDaPonte(env, u, eu)), primeiro: false };
  const primeiro = !outro;
  if (primeiro) {
    // a chave da conta antiga deixa de valer: quem ficou com ela sem sessão aberta pede de novo
    await env.DB.prepare("DELETE FROM one_ponte WHERE usuario = ? AND dispositivo <> ?").bind(u, eu).run();
  }
  await env.DB.prepare(
    `INSERT INTO one_ponte (usuario, dispositivo, chave, aprovado, envelope, criado) VALUES (?, ?, ?, ?, NULL, ?)
     ON CONFLICT (usuario, dispositivo) DO UPDATE SET chave = excluded.chave, aprovado = excluded.aprovado, envelope = NULL, criado = excluded.criado`,
  ).bind(u, eu, chave, primeiro ? 1 : 0, agora).run();
  return { ...(await estadoDaPonte(env, u, eu)), primeiro };
}

async function decidir(env, ctx, d, aprovar) {
  const u = ctx.usuario.id, eu = ctx.dispositivo, alvo = String(d?.dispositivo || "");
  if (!APARELHO.test(alvo) || alvo === eu) throw new ErroOrbit(400, "aparelho_invalido", "Aparelho inválido.");
  if (!(await aprovado(env, u, eu))) throw new ErroOrbit(403, "ponte_desligada", "Ligue a ponte neste aparelho primeiro.");
  if (!aprovar) {
    const r = await env.DB.prepare("DELETE FROM one_ponte WHERE usuario = ? AND dispositivo = ? AND aprovado = 0").bind(u, alvo).run();
    return { ok: !!r.meta?.changes };
  }
  const envelope = envelopeValido(d?.envelope);
  if (!envelope) throw new ErroOrbit(400, "envelope_invalido", "Não deu para aprovar. Tente de novo.");
  const r = await env.DB.prepare("UPDATE one_ponte SET aprovado = 1, envelope = ? WHERE usuario = ? AND dispositivo = ? AND aprovado = 0")
    .bind(envelope, u, alvo).run();
  if (!r.meta?.changes) throw new ErroOrbit(404, "sem_pedido", "Esse aparelho não está mais pedindo para entrar.");
  return { ok: true };
}

async function criarArquivo(env, ctx, d, agora) {
  const u = ctx.usuario.id, eu = ctx.dispositivo, para = String(d?.para || ""), bytes = Number(d?.bytes);
  if (!APARELHO.test(para) || para === eu) throw new ErroOrbit(400, "aparelho_invalido", "Escolha outro aparelho.");
  if (!Number.isInteger(bytes) || bytes < 29) throw new ErroOrbit(400, "tamanho_invalido", "O arquivo está vazio.");
  if (bytes > MAX_ARQUIVO) throw new ErroOrbit(413, "arquivo_grande", "O limite é de 25 MB por arquivo.");
  if (!(await aprovado(env, u, eu)) || !(await aprovado(env, u, para))) throw new ErroOrbit(409, "ponte_desligada", "A ponte não está ligada nos dois aparelhos.");
  await limparPonte(env, agora, u);
  const id = crypto.randomUUID().replace(/-/g, "");
  // a cota é conferida no próprio INSERT: dois envios ao mesmo tempo não passam do limite
  const r = await env.DB.prepare(
    `INSERT INTO one_arquivos (id, usuario, de, para, bytes, pronto, criado) SELECT ?, ?, ?, ?, ?, 0, ?
      WHERE (SELECT COALESCE(SUM(bytes), 0) + ? FROM one_arquivos WHERE usuario = ?) <= ? AND (SELECT COUNT(*) FROM one_arquivos WHERE usuario = ?) < ?`,
  ).bind(id, u, eu, para, bytes, agora, bytes, u, COTA, u, MAX_ARQUIVOS).run();
  if (!r.meta?.changes) throw new ErroOrbit(429, "ponte_cheia", "Há arquivos demais esperando. Receba os anteriores primeiro.");
  return { id, parte: PARTE, partes: Math.ceil(bytes / PARTE) };
}

/** Confere que o arquivo subiu inteiro e o marca como pronto. Chamado pelo envio tipo "arquivo". */
export async function concluirArquivo(env, u, eu, para, id) {
  if (!ID.test(String(id || ""))) throw new ErroOrbit(400, "arquivo_invalido", "Arquivo inválido.");
  const a = await env.DB.prepare("SELECT * FROM one_arquivos WHERE id = ? AND usuario = ? AND de = ? AND para = ?").bind(id, u, eu, para).first();
  if (!a) throw new ErroOrbit(404, "sem_arquivo", "Esse arquivo não está mais no Orbit. Envie de novo.");
  if (a.pronto) throw new ErroOrbit(409, "ja_enviado", "Esse arquivo já foi enviado.");
  const s = await env.DB.prepare("SELECT COALESCE(SUM(bytes), 0) AS t FROM one_pedacos WHERE arquivo = ?").bind(id).first();
  if (Number(s.t) !== Number(a.bytes)) throw new ErroOrbit(409, "envio_incompleto", "Faltaram partes do arquivo. Envie de novo.");
  await env.DB.prepare("UPDATE one_arquivos SET pronto = 1 WHERE id = ?").bind(id).run();
}

async function parte(env, ctx, id, n, metodo, lerBytes, tamanho) {
  const u = ctx.usuario.id, eu = ctx.dispositivo;
  const a = await env.DB.prepare("SELECT * FROM one_arquivos WHERE id = ? AND usuario = ?").bind(id, u).first();
  if (!a) throw new ErroOrbit(404, "sem_arquivo", "Esse arquivo não está mais no Orbit.");
  const total = Number(a.bytes), partes = Math.ceil(total / PARTE);
  if (n < 1 || n > partes) throw new ErroOrbit(400, "parte_invalida", "Parte inválida.");
  if (metodo === "PUT") {
    if (a.de !== eu) throw new ErroOrbit(404, "sem_arquivo", "Esse arquivo não está mais no Orbit.");
    if (a.pronto) throw new ErroOrbit(409, "ja_enviado", "Esse arquivo já foi enviado.");
    if (tamanho > PARTE) throw new ErroOrbit(413, "parte_invalida", "Parte grande demais.");
    const esperado = n < partes ? PARTE : total - (partes - 1) * PARTE;
    const u8 = await lerBytes();
    if (u8.length !== esperado) throw new ErroOrbit(400, "parte_invalida", "A parte chegou incompleta. Tente de novo.");
    const ops = [];
    for (let c = 0; c * CH < u8.length; c++) {
      const f = u8.subarray(c * CH, Math.min(u8.length, (c + 1) * CH));
      ops.push(env.DB.prepare("INSERT OR REPLACE INTO one_pedacos (arquivo, usuario, n, c, bytes, dados) VALUES (?, ?, ?, ?, ?, ?)").bind(id, u, n, c, f.length, paraBase64(f)));
    }
    await env.DB.batch(ops);
    return { ok: true };
  }
  if (metodo === "GET") {
    if (a.para !== eu) throw new ErroOrbit(404, "sem_arquivo", "Esse arquivo não está mais no Orbit.");
    if (!a.pronto) throw new ErroOrbit(409, "envio_incompleto", "Esse arquivo ainda está chegando.");
    const r = await env.DB.prepare("SELECT dados FROM one_pedacos WHERE arquivo = ? AND n = ? ORDER BY c").bind(id, n).all();
    const blocos = (r.results || []).map((x) => deBase64(x.dados));
    return new Response(new Blob(blocos), { headers: { "content-type": "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  }
  throw new ErroOrbit(405, "metodo_nao_permitido", "Método não permitido.");
}

/** Rotas da ponte. Devolve null quando o caminho não é da ponte. */
export async function tratarPonte(env, { caminho, metodo, ctx, lerCorpo, lerBytes, tamanho = 0, agora = Date.now() }) {
  const u = ctx.usuario.id;
  if (caminho === "/id/one/orbit/ponte" && metodo === "POST") return ligar(env, ctx, await lerCorpo(), agora);
  if (caminho === "/id/one/orbit/ponte" && metodo === "DELETE") {
    await esquecerAparelho(env, u, ctx.dispositivo);
    return { ok: true };
  }
  if (caminho === "/id/one/orbit/ponte/aprovar" && metodo === "POST") return decidir(env, ctx, await lerCorpo(), true);
  if (caminho === "/id/one/orbit/ponte/recusar" && metodo === "POST") return decidir(env, ctx, await lerCorpo(), false);
  if (caminho === "/id/one/orbit/arquivos" && metodo === "POST") return criarArquivo(env, ctx, await lerCorpo(), agora);
  const m = /^\/id\/one\/orbit\/arquivos\/([a-f0-9]{32})\/(\d{1,3})$/.exec(caminho);
  if (m) return parte(env, ctx, m[1], Number(m[2]), metodo, lerBytes, tamanho);
  return null;
}

export { apagarArquivo };
