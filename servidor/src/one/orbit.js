// Orbit do Vetorial One: quem está ligado e envio de link ou texto entre os aparelhos da MESMA conta.
//   POST   /id/one/orbit                        { tipo, nome } → marca presença; devolve { aparelhos, envios (para mim) }
//   POST   /id/one/orbit/envios                 { para, tipo:"link"|"texto", conteudo } → { id }
//   DELETE /id/one/orbit/envios/<id>            só o destinatário (marca como recebido, apaga)
//   DELETE /id/one/orbit/aparelhos/<id>         remove o aparelho e encerra a sessão dele
// Ponte (fase 1, src/one/ponte.js): tipos "area" e "arquivo", cifrados de ponta a ponta nos aparelhos.
// O servidor não abre nem executa nada: quem recebe decide o que fazer.
import { removerDispositivo } from "../id/conta.js";
import { ErroOrbit } from "./orbit-erro.js";
import { aprovado, apagarArquivo, concluirArquivo, ehBase64, esquecerAparelho, estadoDaPonte, limparPonte, MAX_CIFRADO, MAX_META, tratarPonte } from "./ponte.js";

export { ErroOrbit };

export const APPS_DO_ORBIT = new Set(["one", "marvin"]);
export const TIPOS_DE_APARELHO = new Set(["pc", "celular", "tablet"]);
export const ONLINE_MS = 90_000;
export const VALIDADE_MS = 86_400_000;
export const ESQUECER_MS = 30 * 86_400_000;
export const MAX_APARELHOS = 10;
export const MAX_NA_FILA = 50;
export const MAX_TEXTO = 2000;

const CONTROLE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
const limpo = (t, max) => String(t ?? "").replace(CONTROLE, "").trim().slice(0, max);

/** Só https, sem usuário e senha no endereço. Devolve o endereço normalizado. */
export function linkSeguro(t) {
  let u;
  try { u = new URL(String(t ?? "").trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return null;
  return u.href.length <= MAX_TEXTO ? u.href : null;
}

function exigirApp(ctx) {
  if (!APPS_DO_ORBIT.has(ctx.app)) throw new ErroOrbit(403, "app_sem_orbit", "O Orbit é só do Vetorial One e do Marvin.");
  if (!ctx.dispositivo) throw new ErroOrbit(400, "sem_aparelho", "Entre de novo neste aparelho.");
}

export async function presenca(env, ctx, d, agora = Date.now()) {
  const u = ctx.usuario.id, eu = ctx.dispositivo;
  const tipo = String(d?.tipo || "");
  if (!TIPOS_DE_APARELHO.has(tipo)) throw new ErroOrbit(400, "tipo_invalido", "Tipo de aparelho inválido.");
  const nome = limpo(d?.nome, 40) || "Aparelho";
  await env.DB.prepare("DELETE FROM one_aparelhos WHERE usuario = ? AND visto < ?").bind(u, agora - ESQUECER_MS).run();
  await env.DB.prepare("DELETE FROM one_envios WHERE usuario = ? AND criado < ?").bind(u, agora - VALIDADE_MS).run();
  await limparPonte(env, agora, u);
  await env.DB.prepare(
    `INSERT INTO one_aparelhos (usuario, dispositivo, tipo, nome, visto) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (usuario, dispositivo) DO UPDATE SET tipo = excluded.tipo, nome = excluded.nome, visto = excluded.visto`,
  ).bind(u, eu, tipo, nome, agora).run();
  // só aparece quem ainda tem sessão aberta (quem saiu ou foi removido some)
  const { results: aparelhos } = await env.DB.prepare(
    `SELECT a.dispositivo AS id, a.tipo, a.nome, a.visto FROM one_aparelhos a
      WHERE a.usuario = ? AND EXISTS (SELECT 1 FROM sessoes s WHERE s.usuario = a.usuario AND s.dispositivo = a.dispositivo AND s.encerrada = 0)
      ORDER BY a.visto DESC LIMIT ?`,
  ).bind(u, MAX_APARELHOS).all();
  const { results: envios } = await env.DB.prepare(
    `SELECT e.id, e.tipo, e.conteudo, e.arquivo, e.criado, COALESCE(a.nome, 'Outro aparelho') AS de
       FROM one_envios e LEFT JOIN one_aparelhos a ON a.usuario = e.usuario AND a.dispositivo = e.de
      WHERE e.usuario = ? AND e.para = ? ORDER BY e.criado LIMIT ?`,
  ).bind(u, eu, MAX_NA_FILA).all();
  const ponte = await estadoDaPonte(env, u, eu);
  const { aparelhos: pontes, ...minha } = ponte;
  return {
    aparelhos: (aparelhos || []).map((a) => ({
      id: a.id, tipo: a.tipo, nome: a.nome, visto: a.visto, online: agora - a.visto <= ONLINE_MS, este: a.id === eu,
      ponte: pontes[a.id] || "desligada",
    })),
    envios: (envios || []).map(({ arquivo, ...e }) => (arquivo ? { ...e, arquivo } : e)),
    ponte: minha,
  };
}

export async function enviar(env, ctx, d, agora = Date.now()) {
  const u = ctx.usuario.id, para = String(d?.para || ""), tipo = String(d?.tipo || "");
  let conteudo, arquivo = null;
  const cifrado = tipo === "area" || tipo === "arquivo";
  if (cifrado) {
    conteudo = String(d?.conteudo ?? "");
    if (!ehBase64(conteudo, tipo === "area" ? MAX_CIFRADO : MAX_META)) throw new ErroOrbit(400, "cifrado_invalido", "Não deu para enviar. Tente de novo.");
  } else if (tipo === "link") {
    conteudo = linkSeguro(d?.conteudo);
    if (!conteudo) throw new ErroOrbit(400, "link_invalido", "Envie um endereço que comece com https://.");
  } else if (tipo === "texto") {
    conteudo = limpo(d?.conteudo, MAX_TEXTO);
    if (!conteudo) throw new ErroOrbit(400, "texto_vazio", "Escreva o que enviar.");
  } else throw new ErroOrbit(400, "tipo_invalido", "Envie um link, um texto ou um arquivo.");
  if (para === ctx.dispositivo) throw new ErroOrbit(400, "mesmo_aparelho", "Escolha outro aparelho.");
  // o destino precisa ser um aparelho desta conta
  const destino = await env.DB.prepare("SELECT 1 AS x FROM one_aparelhos WHERE usuario = ? AND dispositivo = ?").bind(u, para).first();
  if (!destino) throw new ErroOrbit(404, "sem_aparelho_destino", "Esse aparelho não está mais no Orbit.");
  if (cifrado && (!(await aprovado(env, u, ctx.dispositivo)) || !(await aprovado(env, u, para)))) {
    throw new ErroOrbit(409, "ponte_desligada", "A ponte não está ligada nos dois aparelhos.");
  }
  if (tipo === "arquivo") {
    arquivo = String(d?.arquivo || "");
    await concluirArquivo(env, u, ctx.dispositivo, para, arquivo);
  }
  const id = crypto.randomUUID().replace(/-/g, "");
  // o limite é conferido no próprio INSERT
  const r = await env.DB.prepare(
    `INSERT INTO one_envios (id, usuario, de, para, tipo, conteudo, arquivo, criado)
     SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM one_envios WHERE usuario = ? AND criado >= ?) < ?`,
  ).bind(id, u, ctx.dispositivo, para, tipo, conteudo, arquivo, agora, u, agora - VALIDADE_MS, MAX_NA_FILA).run();
  if (!r.meta?.changes && arquivo) await apagarArquivo(env.DB, arquivo);
  if (!r.meta?.changes) throw new ErroOrbit(429, "fila_cheia", "Há envios demais esperando. Receba os anteriores primeiro.");
  return { ok: true, id };
}

/** Rotas /id/one/orbit — chamar com a sessão do Vetorial ID já validada. */
export async function tratarOrbit(env, { caminho, metodo, ctx, lerCorpo, lerBytes, tamanho = 0 }) {
  if (caminho !== "/id/one/orbit" && !caminho.startsWith("/id/one/orbit/")) return null;
  exigirApp(ctx);
  const u = ctx.usuario.id;
  if (caminho === "/id/one/orbit" && metodo === "POST") return presenca(env, ctx, await lerCorpo());
  if (caminho === "/id/one/orbit/envios" && metodo === "POST") return enviar(env, ctx, await lerCorpo());
  const ponte = await tratarPonte(env, { caminho, metodo, ctx, lerCorpo, lerBytes, tamanho });
  if (ponte) return ponte;
  let m = /^\/id\/one\/orbit\/envios\/([a-f0-9]{32})$/.exec(caminho);
  if (m && metodo === "DELETE") {
    const e = await env.DB.prepare("SELECT arquivo FROM one_envios WHERE id = ? AND usuario = ? AND para = ?").bind(m[1], u, ctx.dispositivo).first();
    if (!e) return { ok: false };
    await env.DB.prepare("DELETE FROM one_envios WHERE id = ?").bind(m[1]).run();
    if (e.arquivo) await apagarArquivo(env.DB, e.arquivo);
    return { ok: true };
  }
  m = /^\/id\/one\/orbit\/aparelhos\/([a-f0-9]{64})$/.exec(caminho);
  if (m && metodo === "DELETE") {
    if (m[1] === ctx.dispositivo) throw new ErroOrbit(400, "aparelho_atual", "Para sair deste aparelho use Sair.");
    const existe = await env.DB.prepare("SELECT 1 AS x FROM one_aparelhos WHERE usuario = ? AND dispositivo = ?").bind(u, m[1]).first();
    if (!existe) return { ok: false };
    await removerDispositivo(env, u, m[1]);
    await env.DB.prepare("DELETE FROM one_aparelhos WHERE usuario = ? AND dispositivo = ?").bind(u, m[1]).run();
    await env.DB.prepare("DELETE FROM one_envios WHERE usuario = ? AND (para = ? OR de = ?)").bind(u, m[1], m[1]).run();
    await esquecerAparelho(env, u, m[1]);
    return { ok: true };
  }
  throw new ErroOrbit(405, "metodo_nao_permitido", "Método não permitido.");
}
