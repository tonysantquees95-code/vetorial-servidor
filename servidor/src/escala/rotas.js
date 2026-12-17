// Escala Inteligente (/escala/): o coordenador entra com o Vetorial ID; o colaborador entra com o usuário e a senha
// que o coordenador criou. O colaborador só lê o que foi LIBERADO e não vê o motivo da folga dos colegas.
import { aleatorio, iguais, sha256Hex } from "../loja/cripto.js";
import { ErroLoja } from "../loja/lojas.js";
import { validarSessao } from "../id/conta.js";
import { hashSenha } from "../id/jwt.js";
import { lerFoto, situacaoLeituras } from "./foto.js";

export const ehRotaDaEscala = (c) => c.startsWith("/escala-api/");
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const erro = (status, codigo, msg) => new ErroLoja(status, codigo, msg);
const MAX_DADOS = 600_000;
const MAX_PESSOAS = 100;
const SESSAO_MS = 30 * 86_400_000;
const ID = /^[A-Za-z0-9]{1,12}$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const VALOR = /^(?:\d{2}:\d{2}-\d{2}:\d{2}|X|D|FF|FFA|FE|FN|FAN|JE|AB|CB|FA|AT)$/;

async function corpo(req, max = 2000) {
  const t = await req.text();
  if (t.length > max) throw erro(413, "grande", "Escala grande demais.");
  try {
    const d = JSON.parse(t || "{}");
    if (!d || typeof d !== "object" || Array.isArray(d)) throw 0;
    return d;
  } catch { throw erro(400, "json_invalido", "O corpo precisa ser um JSON válido."); }
}
const texto = (v, n) => String(v ?? "").trim().slice(0, n);

/** Só passa o que a tela do colaborador usa: nada além disto é guardado como escala liberada. */
export function limparPublicado(p) {
  if (!p || typeof p !== "object" || !Array.isArray(p.pessoas) || !p.dias || typeof p.dias !== "object") throw erro(400, "escala_invalida", "Escala inválida.");
  const pessoas = p.pessoas.slice(0, MAX_PESSOAS).filter((x) => x && ID.test(x.id)).map((x) => ({ id: x.id, nome: texto(x.nome, 40), g: "MITN".includes(x.g) && x.g ? String(x.g)[0] : "M" }));
  const ids = new Set(pessoas.map((x) => x.id));
  const dias = {};
  for (const d of Object.keys(p.dias).filter((d) => DATA.test(d)).sort().slice(-430)) {
    const linha = {};
    for (const [id, v] of Object.entries(p.dias[d] || {})) if (ids.has(id) && typeof v === "string" && VALOR.test(v)) linha[id] = v;
    dias[d] = linha;
  }
  const corte = Number.isInteger(p.corte) && p.corte >= 1 && p.corte <= 28 ? p.corte : 1; // dia em que o "mês" da empresa começa
  return { feita: texto(p.feita, 60), liberada: texto(p.liberada, 60), corte, pessoas, dias };
}

/** O que um colaborador pode ver: o próprio dia inteiro (folga, férias…) e, dos colegas, só o horário de quem trabalha. */
export function visaoDo(publicado, emp) {
  const dias = {};
  for (const [d, linha] of Object.entries(publicado.dias)) dias[d] = Object.fromEntries(Object.entries(linha).filter(([id, v]) => id === emp || v.includes(":")));
  return { ...publicado, dias };
}

async function escalaDe(env, usuario, agora) {
  let e = await env.DB.prepare("SELECT * FROM escalas WHERE usuario = ?").bind(usuario).first();
  if (!e) {
    await env.DB.prepare("INSERT OR IGNORE INTO escalas (usuario, codigo, atualizado) VALUES (?, ?, ?)").bind(usuario, aleatorio(5), agora).run();
    e = await env.DB.prepare("SELECT * FROM escalas WHERE usuario = ?").bind(usuario).first();
  }
  return e;
}

async function criarAcesso(env, usuario, d) {
  const emp = String(d.emp || "");
  if (!ID.test(emp)) throw erro(400, "colaborador_invalido", "Colaborador inválido.");
  const base = String(d.nome || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 30) || "colaborador";
  const { results } = await env.DB.prepare("SELECT emp, login FROM escala_acessos WHERE usuario = ?").bind(usuario).all();
  const meu = results.find((x) => x.emp === emp);
  if (!meu && results.length >= MAX_PESSOAS) throw erro(400, "limite", "Limite de colaboradores atingido.");
  let login = meu ? meu.login : base;
  for (let i = 2; results.some((x) => x.emp !== emp && x.login === login); i++) login = base + i;
  const senha = Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => "abcdefghjkmnpqrstuvwxyz23456789"[n % 31]).join("");
  const salt = aleatorio(16);
  await env.DB.prepare("INSERT INTO escala_acessos (usuario, emp, login, senha_hash, salt, provisoria, token, expira) VALUES (?, ?, ?, ?, ?, 1, '', 0) ON CONFLICT(usuario, emp) DO UPDATE SET senha_hash = excluded.senha_hash, salt = excluded.salt, provisoria = 1, token = '', expira = 0")
    .bind(usuario, emp, login, await hashSenha(senha, salt), salt).run();
  return { emp, login, senha };
}

async function entrarColaborador(env, d, ip, agora) {
  const codigo = texto(d.codigo, 20).toLowerCase();
  const login = texto(d.login, 40).toLowerCase();
  const chaves = [[`esc:${codigo}:${login}`, 8], ...(ip ? [[`escip:${ip}`, 40]] : [])];
  await env.DB.prepare("DELETE FROM id_tentativas WHERE quando < ?").bind(agora - 15 * 60_000).run();
  for (const [chave, max] of chaves) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM id_tentativas WHERE chave = ? AND quando > ?").bind(chave, agora - 15 * 60_000).first();
    if (n.n >= max) throw erro(429, "muitas_tentativas", "Muitas tentativas. Espere alguns minutos e tente de novo.");
  }
  const a = await env.DB.prepare("SELECT a.* FROM escala_acessos a JOIN escalas e ON e.usuario = a.usuario WHERE e.codigo = ? AND a.login = ?").bind(codigo, login).first();
  const hash = await hashSenha(String(d.senha || "").slice(0, 100), a ? a.salt : "00".repeat(16)); // tempo parecido com ou sem acesso
  if (!a || !iguais(hash, a.senha_hash)) {
    for (const [chave] of chaves) await env.DB.prepare("INSERT INTO id_tentativas (chave, quando) VALUES (?, ?)").bind(chave, agora).run();
    throw erro(401, "credenciais", "Equipe, usuário ou senha incorretos.");
  }
  const token = `ec_${aleatorio(24)}`;
  await env.DB.prepare("UPDATE escala_acessos SET token = ?, expira = ? WHERE usuario = ? AND emp = ?").bind(await sha256Hex(token), agora + SESSAO_MS, a.usuario, a.emp).run();
  return { token, trocar: !!a.provisoria };
}

async function colaborador(env, req, agora) {
  const t = (/^Bearer\s+(ec_[a-f0-9]+)$/.exec(req.headers.get("authorization") || "") || [])[1];
  const a = t && (await env.DB.prepare("SELECT * FROM escala_acessos WHERE token = ? AND expira > ?").bind(await sha256Hex(t), agora).first());
  if (!a) throw erro(401, "entre_de_novo", "Entre de novo.");
  return a;
}

export async function tratarEscala(req, env, url, caminho, agora = Date.now(), opcoes = {}) {
  const m = req.method;
  try {
    // ---- colaborador
    if (caminho === "/escala-api/entrar" && m === "POST") return json(await entrarColaborador(env, await corpo(req), req.headers.get("cf-connecting-ip") || "", agora));
    if (caminho === "/escala-api/senha" && m === "POST") {
      const a = await colaborador(env, req, agora);
      const nova = String((await corpo(req)).nova || "");
      if (nova.length < 6 || nova.length > 100) throw erro(400, "senha_curta", "A senha precisa ter pelo menos 6 caracteres.");
      const hash = await hashSenha(nova, a.salt);
      if (iguais(hash, a.senha_hash)) throw erro(400, "senha_igual", "Use uma senha diferente da provisória.");
      await env.DB.prepare("UPDATE escala_acessos SET senha_hash = ?, provisoria = 0 WHERE usuario = ? AND emp = ?").bind(hash, a.usuario, a.emp).run();
      return json({ ok: true });
    }
    if (caminho === "/escala-api/minha" && m === "GET") {
      const a = await colaborador(env, req, agora);
      if (a.provisoria) return json({ trocar: true });
      const e = await env.DB.prepare("SELECT publicado FROM escalas WHERE usuario = ?").bind(a.usuario).first();
      return json({ voce: a.emp, ciente: a.ciente || 0, escala: e && e.publicado ? visaoDo(JSON.parse(e.publicado), a.emp) : null });
    }
    if (caminho === "/escala-api/ciente" && m === "POST") {
      const a = await colaborador(env, req, agora);
      if (a.provisoria) throw erro(403, "troque_a_senha", "Crie a sua senha primeiro.");
      await env.DB.prepare("UPDATE escala_acessos SET ciente = ? WHERE usuario = ? AND emp = ?").bind(agora, a.usuario, a.emp).run();
      return json({ ok: true });
    }
    if (caminho === "/escala-api/sair" && m === "POST") {
      const a = await colaborador(env, req, agora);
      await env.DB.prepare("UPDATE escala_acessos SET token = '', expira = 0 WHERE usuario = ? AND emp = ?").bind(a.usuario, a.emp).run();
      return json({ ok: true });
    }

    // ---- coordenador: tudo abaixo vale só para a escala da própria conta
    const { usuario } = await validarSessao(env, req, { agora });
    const e = await escalaDe(env, usuario.id, agora);
    if (caminho === "/escala-api/coordenador" && m === "GET") {
      const { results } = await env.DB.prepare("SELECT emp, login, provisoria, ciente FROM escala_acessos WHERE usuario = ?").bind(usuario.id).all();
      return json({ codigo: e.codigo, nome: usuario.nome || "", versao: e.versao, dados: e.dados ? JSON.parse(e.dados) : null, acessos: results });
    }
    if (caminho === "/escala-api/coordenador" && m === "PUT") {
      const d = await corpo(req, MAX_DADOS);
      if (!d.dados || typeof d.dados !== "object") throw erro(400, "escala_invalida", "Escala inválida.");
      const r = await env.DB.prepare("UPDATE escalas SET dados = ?, versao = versao + 1, atualizado = ? WHERE usuario = ? AND versao = ?").bind(JSON.stringify(d.dados), agora, usuario.id, Number(d.versao) || 0).run();
      if (!r.meta.changes) throw erro(409, "versao_antiga", "A escala foi alterada em outro aparelho. Recarregue a página.");
      return json({ versao: (Number(d.versao) || 0) + 1 });
    }
    if (caminho === "/escala-api/publicar" && m === "POST") {
      const limpo = limparPublicado((await corpo(req, MAX_DADOS)).publicado);
      await env.DB.prepare("UPDATE escalas SET publicado = ?, atualizado = ? WHERE usuario = ?").bind(JSON.stringify(limpo), agora, usuario.id).run();
      await env.DB.prepare("UPDATE escala_acessos SET ciente = 0 WHERE usuario = ?").bind(usuario.id).run(); // escala nova pede nova ciência
      return json({ ok: true });
    }
    if (caminho === "/escala-api/leituras" && m === "GET") return json(await situacaoLeituras(env, usuario.id, agora));
    if (caminho === "/escala-api/ler-foto" && m === "POST") return json(await lerFoto(req, env, usuario.id, { agora, ler: opcoes.ler }));
    if (caminho === "/escala-api/acessos" && m === "POST") return json(await criarAcesso(env, usuario.id, await corpo(req)));
    if (caminho === "/escala-api/acessos" && m === "DELETE") { // equipe trocada: ninguém antigo continua entrando e a escala liberada sai do ar
      await env.DB.prepare("DELETE FROM escala_acessos WHERE usuario = ?").bind(usuario.id).run();
      await env.DB.prepare("UPDATE escalas SET publicado = '' WHERE usuario = ?").bind(usuario.id).run();
      return json({ ok: true });
    }
    const um = /^\/escala-api\/acessos\/([A-Za-z0-9]{1,12})$/.exec(caminho);
    if (um && m === "DELETE") {
      await env.DB.prepare("DELETE FROM escala_acessos WHERE usuario = ? AND emp = ?").bind(usuario.id, um[1]).run();
      return json({ ok: true });
    }
    return json({ error: "não encontrado" }, 404);
  } catch (err) {
    if (err instanceof ErroLoja) return json({ error: err.message, codigo: err.codigo }, err.status);
    console.error("escala", caminho, err && err.stack ? err.stack : err);
    return json({ error: "erro interno" }, 500);
  }
}
