// Vindexial PDF na web: o download pede o Vetorial ID e não tem limite diário (decisão do Toni em 2026-12-04).
// Só guardamos a contagem por dia; o arquivo é processado no aparelho e nunca é enviado.
import { ErroId, validarSessao } from "../id/conta.js";
import { comPrivilegios } from "../loja/lojas.js";
import { estadoDaAssinatura } from "../loja/assinatura.js";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS } });
export const ehRotaPdf = (c) => c.startsWith("/pdf/uso");

/** Dia no fuso de Brasília (-3), AAAA-MM-DD. */
export const diaDeBrasilia = (agora = Date.now()) => new Date(agora - 3 * 3_600_000).toISOString().slice(0, 10);

/** Plano pago ou testador. Não vale para o PDF (livre para todos); as outras ferramentas grátis usam para os limites delas. */
export async function semLimite(env, usuario, agora = Date.now()) {
  if (!usuario?.loja) return false;
  const loja = await comPrivilegios(env, await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(usuario.loja).first());
  if (!loja) return false;
  const e = await estadoDaAssinatura(env, loja, agora);
  return !!e.acesso && !e.emTeste;
}

export async function situacao(env, usuario, agora = Date.now()) {
  const l = await env.DB.prepare("SELECT usos FROM pdf_uso WHERE usuario = ? AND dia = ?").bind(usuario.id, diaDeBrasilia(agora)).first();
  return { ilimitado: true, limite: null, usados: l?.usos ?? 0, restantes: null };
}

/** Conta o download (só para saber quanto a ferramenta é usada); nunca barra. */
export async function registrarUso(env, usuario, agora = Date.now()) {
  await env.DB.prepare("INSERT INTO pdf_uso (usuario, dia, usos) VALUES (?, ?, 1) ON CONFLICT (usuario, dia) DO UPDATE SET usos = usos + 1").bind(usuario.id, diaDeBrasilia(agora)).run();
  return { ok: true, ...(await situacao(env, usuario, agora)) };
}

export async function tratarPdf(req, env, url, caminho) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    const ctx = await validarSessao(env, req, {});
    if (caminho === "/pdf/uso" && req.method === "GET") return json(await situacao(env, ctx.usuario));
    if (caminho === "/pdf/uso" && req.method === "POST") {
      const r = await registrarUso(env, ctx.usuario);
      return json(r);
    }
    return json({ error: "não encontrado" }, 404);
  } catch (e) {
    if (e instanceof ErroId) return json({ error: e.message, codigo: e.codigo }, e.status);
    console.error("pdf", caminho, e && e.stack ? e.stack : e);
    return json({ error: "erro interno" }, 500);
  }
}
