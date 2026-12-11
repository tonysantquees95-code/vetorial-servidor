/**
 * Mistério no Boteco (Brazzuca), jogo de detetive para 3 a 6 pessoas, cada uma no seu celular.
 *
 *   POST /misterio/criar               {nome}                      → {codigo, token, ...visão}
 *   POST /misterio/criar               {nome, adversarios:["facil","medio","dificil"]}  → sala solo já começada (2 ou 3 do computador)
 *   POST /misterio/entrar              {codigo, nome}              → {codigo, token, ...visão}
 *   GET  /misterio/sala/<COD>?v=<n>    (Authorization: Bearer <token da sala>) → visão, ou {mudou:false} se nada mudou
 *   POST /misterio/sala/<COD>/<acao>   iniciar | mover | palpitar | acusar | passar | sair
 *
 * Sem login: quem entra recebe um token só daquela sala. O token e as cartas dos outros nunca saem daqui.
 * A sala fica numa linha da tabela misterio_salas; cada jogada usa a coluna `versao` para duas pessoas
 * jogando ao mesmo tempo não pisarem uma na outra.
 */
import { novaSala, novaSalaSolo, jogarBots, entrar, iniciar, mover, palpitar, acusar, passar, sair, visao } from "./jogo.js";

const CABECALHOS = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "cache-control": "no-store",
};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: CABECALHOS });
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const VALIDADE_MS = 24 * 3600 * 1000;

export const ehRotaDoMisterio = (caminho) => caminho === "/misterio" || caminho.startsWith("/misterio/");

function aleatorio(tamanho, alfabeto) {
  const b = crypto.getRandomValues(new Uint8Array(tamanho));
  return Array.from(b, (x) => alfabeto[x % alfabeto.length]).join("");
}
const novoToken = () => aleatorio(32, ALFABETO + ALFABETO.toLowerCase());
const rndSeguro = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;

async function ler(env, codigo) {
  const l = await env.DB.prepare("SELECT estado, versao, atualizado FROM misterio_salas WHERE codigo = ?").bind(codigo).first();
  if (!l) return null;
  if (Date.now() - l.atualizado > VALIDADE_MS) {
    await env.DB.prepare("DELETE FROM misterio_salas WHERE codigo = ?").bind(codigo).run();
    return null;
  }
  return { estado: JSON.parse(l.estado), versao: l.versao };
}

// Lê, aplica a jogada e grava só se ninguém mexeu no meio; senão repete (até 5 vezes).
async function aplicar(env, codigo, token, fn) {
  for (let t = 0; t < 5; t++) {
    const s = await ler(env, codigo);
    if (!s) return { status: 404, corpo: { error: "Sala não encontrada. Confira o código." } };
    const quem = typeof token === "string" && token ? s.estado.jogadores.findIndex((j) => j.token === token) : -1;
    if (fn.precisaDeToken !== false && quem < 0) return { status: 401, corpo: { error: "Você não está nesta sala." } };
    const r = fn(s.estado, quem);
    if (r.erro) return { status: 400, corpo: { error: r.erro } };
    if (r.nada) return { status: 200, corpo: { ok: true, ...(quem >= 0 ? visao(s.estado, quem) : {}) } };
    if (r.vazia) {
      await env.DB.prepare("DELETE FROM misterio_salas WHERE codigo = ?").bind(codigo).run();
      return { status: 200, corpo: { ok: true, saiu: true } };
    }
    s.estado.versao = s.versao + 1;
    const u = await env.DB.prepare("UPDATE misterio_salas SET estado = ?, versao = ?, atualizado = ? WHERE codigo = ? AND versao = ?")
      .bind(JSON.stringify(s.estado), s.estado.versao, Date.now(), codigo, s.versao).run();
    if (u.meta.changes === 1) {
      if (r.saiu) return { status: 200, corpo: { ok: true, saiu: true } };
      const eu = r.indice ?? quem;
      return { status: 200, corpo: { ok: true, ...(eu >= 0 && s.estado.jogadores[eu] ? visao(s.estado, eu) : {}), ...(r.token ? { token: r.token } : {}) } };
    }
  }
  return { status: 409, corpo: { error: "A mesa estava movimentada. Tente de novo." } };
}

async function corpoJson(req) {
  try {
    const t = await req.text();
    if (t.length > 2000) return {};
    const o = JSON.parse(t || "{}");
    return o && typeof o === "object" ? o : {};
  } catch { return {}; }
}

function tokenDe(req, url) {
  const h = req.headers.get("authorization") || "";
  const m = /^Bearer\s+([A-Za-z0-9]{16,64})$/.exec(h);
  return m ? m[1] : (/^[A-Za-z0-9]{16,64}$/.test(url.searchParams.get("t") || "") ? url.searchParams.get("t") : "");
}

async function limitar(req, env, chave) {
  if (!env.LIMITADOR) return true;
  const ip = req.headers.get("cf-connecting-ip") || "?";
  return (await env.LIMITADOR.limit({ key: `${chave}:${ip}` })).success;
}

export async function tratarMisterio(req, env, url, caminho) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CABECALHOS });
  if (!env.DB) return json({ error: "sem banco" }, 503);

  if (caminho === "/misterio/criar" && req.method === "POST") {
    if (!(await limitar(req, env, "misterio-criar"))) return json({ error: "Muitas salas em pouco tempo. Espere um minuto." }, 429);
    const c = await corpoJson(req);
    const token = novoToken();
    for (let t = 0; t < 6; t++) {
      const codigo = aleatorio(5, ALFABETO);
      const n = Array.isArray(c.adversarios) ? novaSalaSolo(codigo, c.nome, token, c.adversarios, rndSeguro) : novaSala(codigo, c.nome, token);
      if (n.erro) return json({ error: n.erro }, 400);
      const r = await env.DB.prepare("INSERT OR IGNORE INTO misterio_salas (codigo, estado, versao, atualizado) VALUES (?, ?, 1, ?)")
        .bind(codigo, JSON.stringify(n.estado), Date.now()).run();
      if (r.meta.changes === 1) return json({ ok: true, token, ...visao(n.estado, 0) });
    }
    return json({ error: "Não deu para criar a sala. Tente de novo." }, 503);
  }

  if (caminho === "/misterio/entrar" && req.method === "POST") {
    if (!(await limitar(req, env, "misterio-entrar"))) return json({ error: "Muitas tentativas. Espere um minuto." }, 429);
    const c = await corpoJson(req);
    const codigo = String(c.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    if (codigo.length !== 5) return json({ error: "O código tem 5 letras ou números." }, 400);
    const token = novoToken();
    const fn = (e) => { const r = entrar(e, c.nome, token); return r.erro ? r : { ...r, token }; };
    fn.precisaDeToken = false;
    const r = await aplicar(env, codigo, "", fn);
    return json(r.corpo, r.status);
  }

  const m = /^\/misterio\/sala\/([A-Za-z0-9]{5})(?:\/([a-z]+))?$/.exec(caminho);
  if (!m) return json({ error: "não encontrado" }, 404);
  const codigo = m[1].toUpperCase(), acao = m[2];
  const token = tokenDe(req, url);

  if (!acao && req.method === "GET") {
    const s = await ler(env, codigo);
    if (!s) return json({ error: "Sala não encontrada. Confira o código." }, 404);
    const quem = token ? s.estado.jogadores.findIndex((j) => j.token === token) : -1;
    if (quem < 0) return json({ error: "Você não está nesta sala." }, 401);
    if (Number(url.searchParams.get("v")) === s.versao) return json({ ok: true, mudou: false, versao: s.versao });
    return json({ ok: true, mudou: true, ...visao(s.estado, quem) });
  }

  if (acao && req.method === "POST") {
    if (!(await limitar(req, env, "misterio-jogada"))) return json({ error: "Calma, muitas jogadas seguidas." }, 429);
    const c = await corpoJson(req);
    let fn;
    const comBots = (f) => (e, q) => { const r = f(e, q); if (!r.erro && !r.vazia) jogarBots(e, rndSeguro); return r; };
    if (acao === "iniciar") fn = (e, q) => iniciar(e, q, rndSeguro);
    else if (acao === "mover") fn = (e, q) => mover(e, q, c.sala);
    else if (acao === "palpitar") fn = (e, q) => palpitar(e, q, c.suspeito, c.objeto, rndSeguro);
    else if (acao === "acusar") fn = (e, q) => acusar(e, q, c.suspeito, c.objeto, c.sala);
    else if (acao === "passar") fn = (e, q) => passar(e, q);
    else if (acao === "sair") fn = (e, q) => { const r = sair(e, q); return r.erro ? r : { ...r, saiu: true }; };
    else return json({ error: "não encontrado" }, 404);
    fn = comBots(fn);
    const r = await aplicar(env, codigo, token, fn);
    return json(r.corpo, r.status);
  }
  return json({ error: "não encontrado" }, 404);
}

export async function limparMisterio(env) {
  await env.DB.prepare("DELETE FROM misterio_salas WHERE atualizado < ?").bind(Date.now() - VALIDADE_MS).run();
}
