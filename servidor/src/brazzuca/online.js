/**
 * Brazzuca online: apelido, amigos, convites e mesas em dupla. Tudo exige o Vetorial ID (Bearer, app "brazzuca").
 *
 *   GET  /brazzuca/online/perfil                     → {apelido|null}
 *   PUT  /brazzuca/online/perfil          {apelido}  → {apelido}         (3 a 16 letras, números ou _)
 *   GET  /brazzuca/online/amigos                     → {amigos[], recebidos[], enviados[]}
 *   POST /brazzuca/online/amigos/<pedir|aceitar|recusar|remover> {apelido}
 *   GET  /brazzuca/online/convites                   → {convites:[{codigo, de, jogo}]}
 *   POST /brazzuca/online/mesa/criar      {jogo, convidar?} → visão da mesa
 *   POST /brazzuca/online/mesa/entrar     {codigo}           → visão da mesa
 *   GET  /brazzuca/online/mesa/<COD>?v=<n>                   → visão, ou {mudou:false}
 *   POST /brazzuca/online/mesa/<COD>/<jogar|fim|desistir|sumiu|revanche|frase|convidar|recusar|sair>
 *
 * A mesa fica numa linha de bz_mesas (regras em mesa.js). Convites só entre amigos.
 */
import { validarSessao } from "../id/conta.js";
import { JOGOS, FRASES, novaMesa, entrar, jogar, finalizar, sumiu, desistir, sair, revanche, frase, visao, assento } from "./mesa.js";

const CABECALHOS = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
  "cache-control": "no-store",
};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: CABECALHOS });
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const VALIDADE_MESA_MS = 6 * 3600 * 1000;
const VALIDADE_CONVITE_MS = 3600 * 1000;
const MAX_AMIGOS = 100;
const ONLINE_MS = 2 * 60 * 1000;

export const ehRotaDoBrazzucaOnline = (c) => c === "/brazzuca/online" || c.startsWith("/brazzuca/online/");

class Erro extends Error { constructor(status, mensagem, extra = {}) { super(mensagem); this.status = status; this.extra = extra; } }

function aleatorio(n, alfabeto) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => alfabeto[x % alfabeto.length]).join("");
}
const novaSemente = () => crypto.getRandomValues(new Uint32Array(1))[0];

async function corpoJson(req) {
  try {
    const t = await req.text();
    if (t.length > 2000) return {};
    const o = JSON.parse(t || "{}");
    return o && typeof o === "object" ? o : {};
  } catch { return {}; }
}

async function limitar(req, env, chave) {
  if (!env.LIMITADOR) return true;
  const ip = req.headers.get("cf-connecting-ip") || "?";
  return (await env.LIMITADOR.limit({ key: `${chave}:${ip}` })).success;
}

export function apelidoValido(a) {
  const t = String(a ?? "").trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(t)) throw new Erro(400, "O apelido tem de 3 a 16 letras, números ou _ (sem espaço nem acento).");
  return t;
}

const perfilDe = (env, u) => env.DB.prepare("SELECT usuario, apelido, visto FROM bz_perfis WHERE usuario = ?").bind(u).first();
const perfilPorApelido = (env, a) => env.DB.prepare("SELECT usuario, apelido, visto FROM bz_perfis WHERE chave = ?").bind(String(a ?? "").trim().toLowerCase()).first();

async function precisaDePerfil(env, u) {
  const p = await perfilDe(env, u);
  if (!p) throw new Erro(409, "Escolha o seu apelido do Brazzuca primeiro.", { semApelido: true });
  return p;
}

async function definirApelido(env, u, apelido, agora) {
  const a = apelidoValido(apelido), chave = a.toLowerCase();
  const dono = await env.DB.prepare("SELECT usuario FROM bz_perfis WHERE chave = ?").bind(chave).first();
  if (dono && dono.usuario !== u) throw new Erro(409, "Esse apelido já está em uso. Escolha outro.");
  const ja = await perfilDe(env, u);
  if (ja) await env.DB.prepare("UPDATE bz_perfis SET apelido = ?, chave = ?, visto = ? WHERE usuario = ?").bind(a, chave, agora, u).run();
  else {
    const r = await env.DB.prepare("INSERT OR IGNORE INTO bz_perfis (usuario, apelido, chave, criado, visto) VALUES (?, ?, ?, ?, ?)").bind(u, a, chave, agora, agora).run();
    if (r.meta.changes !== 1) throw new Erro(409, "Esse apelido já está em uso. Escolha outro.");
  }
  return { apelido: a };
}

// ------------------------------------------------------------------ amigos
async function estadoDaAmizade(env, a, b) {
  return env.DB.prepare("SELECT de, para, estado FROM bz_amigos WHERE (de = ? AND para = ?) OR (de = ? AND para = ?)").bind(a, b, b, a).first();
}
export async function sao_amigos(env, a, b) {
  const l = await estadoDaAmizade(env, a, b);
  return !!l && l.estado === "amigos";
}

async function listaDeAmigos(env, u, agora) {
  const { results } = await env.DB.prepare(
    `SELECT a.de, a.para, a.estado, p.apelido, p.visto FROM bz_amigos a
     JOIN bz_perfis p ON p.usuario = CASE WHEN a.de = ?1 THEN a.para ELSE a.de END
     WHERE a.de = ?1 OR a.para = ?1 ORDER BY lower(p.apelido)`).bind(u).all();
  const r = { amigos: [], recebidos: [], enviados: [] };
  for (const x of results) {
    if (x.estado === "amigos") r.amigos.push({ apelido: x.apelido, online: agora - x.visto < ONLINE_MS });
    else if (x.para === u) r.recebidos.push({ apelido: x.apelido });
    else r.enviados.push({ apelido: x.apelido });
  }
  return r;
}

async function acaoDeAmizade(env, u, acao, apelido, agora) {
  const outro = await perfilPorApelido(env, apelido);
  if (!outro) throw new Erro(404, "Não achei ninguém com esse apelido.");
  if (outro.usuario === u) throw new Erro(400, "Esse é o seu próprio apelido.");
  const l = await estadoDaAmizade(env, u, outro.usuario);
  if (acao === "pedir") {
    if (l && l.estado === "amigos") throw new Erro(409, "Vocês já são amigos.");
    if (l && l.de === u) throw new Erro(409, "Você já enviou o pedido. Espere a resposta.");
    if (l && l.de === outro.usuario) {
      await env.DB.prepare("UPDATE bz_amigos SET estado = 'amigos' WHERE de = ? AND para = ?").bind(outro.usuario, u).run();
      return { ok: true, amigos: true };
    }
    const n = await env.DB.prepare("SELECT count(*) AS n FROM bz_amigos WHERE de = ?1 OR para = ?1").bind(u).first();
    if (n.n >= MAX_AMIGOS) throw new Erro(409, "Você chegou ao limite de amigos e pedidos.");
    await env.DB.prepare("INSERT OR IGNORE INTO bz_amigos (de, para, estado, criado) VALUES (?, ?, 'pedido', ?)").bind(u, outro.usuario, agora).run();
    return { ok: true, enviado: true };
  }
  if (acao === "aceitar") {
    if (!l || l.estado !== "pedido" || l.para !== u) throw new Erro(404, "Não há pedido dessa pessoa.");
    await env.DB.prepare("UPDATE bz_amigos SET estado = 'amigos' WHERE de = ? AND para = ?").bind(outro.usuario, u).run();
    return { ok: true, amigos: true };
  }
  if (acao === "recusar") {
    if (!l || l.estado !== "pedido" || l.para !== u) throw new Erro(404, "Não há pedido dessa pessoa.");
    await env.DB.prepare("DELETE FROM bz_amigos WHERE de = ? AND para = ?").bind(outro.usuario, u).run();
    return { ok: true };
  }
  if (acao === "remover") {
    if (!l) throw new Erro(404, "Vocês não são amigos.");
    await env.DB.prepare("DELETE FROM bz_amigos WHERE (de = ? AND para = ?) OR (de = ? AND para = ?)").bind(u, outro.usuario, outro.usuario, u).run();
    return { ok: true };
  }
  throw new Erro(404, "não encontrado");
}

// ------------------------------------------------------------------ mesas
async function lerMesa(env, codigo, agora) {
  const l = await env.DB.prepare("SELECT estado, versao, atualizado, visto0, visto1 FROM bz_mesas WHERE codigo = ?").bind(codigo).first();
  if (!l) return null;
  if (agora - l.atualizado > VALIDADE_MESA_MS) {
    await env.DB.prepare("DELETE FROM bz_mesas WHERE codigo = ?").bind(codigo).run();
    return null;
  }
  const estado = JSON.parse(l.estado);
  estado.versao = l.versao;
  return { estado, versao: l.versao, vistos: [l.visto0, l.visto1] };
}

// Lê, aplica a jogada e grava só se ninguém mexeu no meio; senão repete (até 5 vezes).
async function aplicar(env, codigo, usuario, agora, fn) {
  for (let t = 0; t < 5; t++) {
    const s = await lerMesa(env, codigo, agora);
    if (!s) throw new Erro(404, "Mesa não encontrada. Confira o código.");
    const seat = assento(s.estado, usuario);
    if (seat < 0) throw new Erro(403, "Você não está nesta mesa.");
    const r = fn(s.estado, seat, s.vistos);
    if (r.erro) {
      if (r.atrasada) return { visao: visao(s.estado, seat, codigo), atrasada: true, erro: r.erro };
      throw new Erro(400, r.erro);
    }
    if (r.nada) return { visao: visao(s.estado, seat, codigo) };
    if (r.vazia) {
      await env.DB.prepare("DELETE FROM bz_mesas WHERE codigo = ?").bind(codigo).run();
      await env.DB.prepare("DELETE FROM bz_convites WHERE codigo = ?").bind(codigo).run();
      return { saiu: true };
    }
    const novoEstado = { ...s.estado }; delete novoEstado.versao;
    const u = await env.DB.prepare("UPDATE bz_mesas SET estado = ?, versao = ?, atualizado = ? WHERE codigo = ? AND versao = ?")
      .bind(JSON.stringify(novoEstado), s.versao + 1, agora, codigo, s.versao).run();
    if (u.meta.changes === 1) {
      s.estado.versao = s.versao + 1;
      return { visao: visao(s.estado, seat, codigo), saiu: !!r.saiu };
    }
  }
  throw new Erro(409, "A mesa estava movimentada. Tente de novo.");
}

async function criarMesa(env, u, perfil, jogo, convidar, agora) {
  if (!JOGOS[jogo]) throw new Erro(400, "Esse jogo ainda não tem modo online.");
  let amigo = null;
  if (convidar) {
    amigo = await perfilPorApelido(env, convidar);
    if (!amigo || !(await sao_amigos(env, u, amigo.usuario))) throw new Erro(400, "Só dá para convidar amigos. Peça a amizade primeiro.");
  }
  for (let t = 0; t < 6; t++) {
    const codigo = aleatorio(5, ALFABETO);
    const n = novaMesa(jogo, u, perfil.apelido, novaSemente());
    const r = await env.DB.prepare("INSERT OR IGNORE INTO bz_mesas (codigo, jogo, estado, versao, atualizado, visto0, visto1) VALUES (?, ?, ?, 1, ?, ?, 0)")
      .bind(codigo, jogo, JSON.stringify(n.estado), agora, agora).run();
    if (r.meta.changes === 1) {
      if (amigo) await convidarAmigo(env, codigo, u, perfil.apelido, jogo, amigo.usuario, agora);
      n.estado.versao = 1;
      return visao(n.estado, 0, codigo);
    }
  }
  throw new Erro(503, "Não deu para criar a mesa. Tente de novo.");
}

async function convidarAmigo(env, codigo, de, deNome, jogo, para, agora) {
  await env.DB.prepare("INSERT OR REPLACE INTO bz_convites (codigo, para, de, de_nome, jogo, criado) VALUES (?, ?, ?, ?, ?, ?)").bind(codigo, para, de, deNome, jogo, agora).run();
}

async function entrarNaMesa(env, u, perfil, codigo, agora) {
  const r = await aplicar(env, codigo, u, agora, () => ({ nada: true })).catch(async (e) => {
    if (!(e instanceof Erro) || e.status !== 403) throw e;
    return null;
  });
  if (r) return r.visao; // já estava na mesa (voltou)
  const r2 = await aplicarEntrada(env, codigo, u, perfil, agora);
  await env.DB.prepare("DELETE FROM bz_convites WHERE codigo = ? AND para = ?").bind(codigo, u).run();
  return r2;
}
async function aplicarEntrada(env, codigo, u, perfil, agora) {
  for (let t = 0; t < 5; t++) {
    const s = await lerMesa(env, codigo, agora);
    if (!s) throw new Erro(404, "Mesa não encontrada. Confira o código.");
    const r = entrar(s.estado, u, perfil.apelido);
    if (r.erro) throw new Erro(409, r.erro);
    const novo = { ...s.estado }; delete novo.versao;
    const up = await env.DB.prepare("UPDATE bz_mesas SET estado = ?, versao = ?, atualizado = ?, visto1 = ? WHERE codigo = ? AND versao = ?")
      .bind(JSON.stringify(novo), s.versao + 1, agora, agora, codigo, s.versao).run();
    if (up.meta.changes === 1) { s.estado.versao = s.versao + 1; return visao(s.estado, r.assento, codigo); }
  }
  throw new Erro(409, "A mesa estava movimentada. Tente de novo.");
}

export async function tratarBrazzucaOnline(req, env, url, caminho, { autenticar = validarSessao, agora = Date.now() } = {}) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CABECALHOS });
  if (!env.DB) return json({ error: "sem banco" }, 503);
  try {
    const ctx = await autenticar(env, req, {});
    const u = ctx.usuario.id;
    if (ctx.app && ctx.app !== "brazzuca") throw new Erro(403, "Entre no Brazzuca com o seu Vetorial ID.");

    if (caminho === "/brazzuca/online/perfil") {
      if (req.method === "GET") { const p = await perfilDe(env, u); return json({ ok: true, apelido: p ? p.apelido : null, frases: FRASES }); }
      if (req.method === "PUT" || req.method === "POST") {
        if (!(await limitar(req, env, "bz-apelido"))) return json({ error: "Muitas tentativas. Espere um minuto." }, 429);
        return json({ ok: true, ...(await definirApelido(env, u, (await corpoJson(req)).apelido, agora)) });
      }
    }
    const perfil = await precisaDePerfil(env, u);
    if (agora - perfil.visto > 30_000) await env.DB.prepare("UPDATE bz_perfis SET visto = ? WHERE usuario = ?").bind(agora, u).run();

    if (caminho === "/brazzuca/online/amigos" && req.method === "GET") return json({ ok: true, ...(await listaDeAmigos(env, u, agora)) });
    const am = /^\/brazzuca\/online\/amigos\/(pedir|aceitar|recusar|remover)$/.exec(caminho);
    if (am && req.method === "POST") {
      if (!(await limitar(req, env, "bz-amigos"))) return json({ error: "Calma, muitos pedidos seguidos." }, 429);
      return json(await acaoDeAmizade(env, u, am[1], (await corpoJson(req)).apelido, agora));
    }
    if (caminho === "/brazzuca/online/convites" && req.method === "GET") {
      const { results } = await env.DB.prepare("SELECT codigo, de_nome AS de, jogo FROM bz_convites WHERE para = ? AND criado > ? ORDER BY criado DESC LIMIT 20")
        .bind(u, agora - VALIDADE_CONVITE_MS).all();
      return json({ ok: true, convites: results });
    }
    if (caminho === "/brazzuca/online/mesa/criar" && req.method === "POST") {
      if (!(await limitar(req, env, "bz-mesa-criar"))) return json({ error: "Muitas mesas em pouco tempo. Espere um minuto." }, 429);
      const c = await corpoJson(req);
      return json({ ok: true, ...(await criarMesa(env, u, perfil, String(c.jogo), c.convidar ? String(c.convidar) : "", agora)) });
    }
    if (caminho === "/brazzuca/online/mesa/entrar" && req.method === "POST") {
      if (!(await limitar(req, env, "bz-mesa-entrar"))) return json({ error: "Muitas tentativas. Espere um minuto." }, 429);
      const codigo = String((await corpoJson(req)).codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
      if (codigo.length !== 5) throw new Erro(400, "O código tem 5 letras ou números.");
      return json({ ok: true, ...(await entrarNaMesa(env, u, perfil, codigo, agora)) });
    }

    const m = /^\/brazzuca\/online\/mesa\/([A-Za-z0-9]{5})(?:\/([a-z]+))?$/.exec(caminho);
    if (!m) return json({ error: "não encontrado" }, 404);
    const codigo = m[1].toUpperCase(), acao = m[2];

    if (!acao && req.method === "GET") {
      const s = await lerMesa(env, codigo, agora);
      if (!s) throw new Erro(404, "Mesa não encontrada. Confira o código.");
      const seat = assento(s.estado, u);
      if (seat < 0) throw new Erro(403, "Você não está nesta mesa.");
      if (agora - s.vistos[seat] > 15_000) await env.DB.prepare(`UPDATE bz_mesas SET visto${seat} = ? WHERE codigo = ?`).bind(agora, codigo).run();
      const outroVisto = s.vistos[1 - seat];
      const extra = { outroOnline: s.estado.comecou ? agora - outroVisto < 45_000 : null };
      if (Number(url.searchParams.get("v")) === s.versao) return json({ ok: true, mudou: false, versao: s.versao, ...extra });
      return json({ ok: true, mudou: true, ...visao(s.estado, seat, codigo), ...extra });
    }
    if (acao && req.method === "POST") {
      if (!(await limitar(req, env, "bz-mesa-jogada"))) return json({ error: "Calma, muitas jogadas seguidas." }, 429);
      const c = await corpoJson(req);
      let fn;
      if (acao === "jogar") fn = (e, q) => jogar(e, q, c.n, c.m);
      else if (acao === "fim") fn = (e, q) => finalizar(e, q, c.v, agora);
      else if (acao === "desistir") fn = (e, q) => desistir(e, q);
      else if (acao === "sumiu") fn = (e, q, vistos) => sumiu(e, q, vistos[1 - q], agora);
      else if (acao === "revanche") fn = (e, q) => revanche(e, q, novaSemente());
      else if (acao === "frase") fn = (e, q) => frase(e, q, c.i);
      else if (acao === "sair") fn = (e, q) => { const r = sair(e, q); return r.erro || r.vazia ? r : { ...r, saiu: true }; };
      else if (acao === "convidar") {
        const s = await lerMesa(env, codigo, agora);
        if (!s || assento(s.estado, u) < 0) throw new Erro(403, "Você não está nesta mesa.");
        if (s.estado.comecou) throw new Erro(409, "A mesa já tem os dois jogadores.");
        const amigo = await perfilPorApelido(env, c.apelido);
        if (!amigo || !(await sao_amigos(env, u, amigo.usuario))) throw new Erro(400, "Só dá para convidar amigos.");
        await convidarAmigo(env, codigo, u, perfil.apelido, s.estado.jogo, amigo.usuario, agora);
        return json({ ok: true });
      } else if (acao === "recusar") {
        await env.DB.prepare("DELETE FROM bz_convites WHERE codigo = ? AND para = ?").bind(codigo, u).run();
        return json({ ok: true });
      } else return json({ error: "não encontrado" }, 404);
      const r = await aplicar(env, codigo, u, agora, fn);
      if (r.saiu && !r.visao) return json({ ok: true, saiu: true });
      return json({ ok: true, ...(r.visao || {}), ...(r.saiu ? { saiu: true } : {}), ...(r.atrasada ? { atrasada: true, aviso: r.erro } : {}) });
    }
    return json({ error: "não encontrado" }, 404);
  } catch (e) {
    if (e && typeof e.status === "number") return json({ error: e.message, ...(e.codigo ? { codigo: e.codigo } : {}), ...(e.dados || {}), ...(e.extra || {}) }, e.status);
    console.error("brazzuca online", e);
    return json({ error: "Algo deu errado. Tente de novo." }, 500);
  }
}

export async function limparBrazzucaOnline(env, agora = Date.now()) {
  await env.DB.prepare("DELETE FROM bz_mesas WHERE atualizado < ?").bind(agora - VALIDADE_MESA_MS).run();
  await env.DB.prepare("DELETE FROM bz_convites WHERE criado < ?").bind(agora - VALIDADE_CONVITE_MS).run();
}
