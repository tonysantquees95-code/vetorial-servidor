// Funil de cadastro para o Painel Dev e para o relatório de marketing: de onde as pessoas chegam, quantas se cadastram e quantos pagamentos entram.
// Só soma números por dia, etapa e origem. Não guarda e-mail, IP, conta, navegador nem cookie, e não usa rastreador de terceiros.
import { diaDeBrasilia } from "./visitas.js";

const DIA = 86400000;
export const ETAPAS = ["entrada", "cadastro"];
export const ORIGENS = ["instagram", "google", "whatsapp", "facebook", "tiktok", "youtube", "busca", "indicacao", "direto", "app", "outro"];

/** Qualquer coisa fora da lista vira "outro"; vazio vira "direto". Evita guardar texto livre vindo do navegador. */
export function origemLimpa(o) {
  const s = String(o ?? "").trim().toLowerCase();
  if (!s) return "direto";
  return ORIGENS.includes(s) ? s : "outro";
}

/** Soma 1 na etapa do dia. Nunca derruba quem chamou: o cadastro e o site seguem iguais se o contador falhar. */
export async function contarEtapa(env, etapa, origem, agora = Date.now()) {
  try {
    if (!env.DB || !ETAPAS.includes(etapa)) return false;
    await env.DB.prepare("INSERT INTO funil_diario (dia, etapa, origem, total) VALUES (?, ?, ?, 1) ON CONFLICT(dia, etapa, origem) DO UPDATE SET total = total + 1")
      .bind(diaDeBrasilia(agora), etapa, origemLimpa(origem)).run();
    return true;
  } catch (e) { console.error("funil", e); return false; }
}

/** Últimos `dias` dias: entradas e cadastros por origem, com a taxa, a série dia a dia e os pagamentos confirmados no período (sem origem). */
export async function resumoDoFunil(env, dias = 7, agora = Date.now()) {
  const n = Math.min(90, Math.max(1, dias | 0));
  const desde = diaDeBrasilia(agora - (n - 1) * DIA);
  const inicio = Date.parse(desde + "T03:00:00Z"); // meia-noite de Brasília
  const { results } = await env.DB.prepare("SELECT etapa, origem, SUM(total) AS total FROM funil_diario WHERE dia >= ? GROUP BY etapa, origem").bind(desde).all();
  // série dia a dia (todas as origens somadas), com os dias sem movimento em zero, para o gráfico do Painel Dev
  const porDia = await env.DB.prepare("SELECT dia, etapa, SUM(total) AS total FROM funil_diario WHERE dia >= ? GROUP BY dia, etapa").bind(desde).all();
  const mapaDia = new Map();
  for (const r of porDia.results || []) {
    const d = mapaDia.get(r.dia) || { entradas: 0, cadastros: 0 };
    if (r.etapa === "entrada") d.entradas += r.total; else if (r.etapa === "cadastro") d.cadastros += r.total;
    mapaDia.set(r.dia, d);
  }
  const serie = [];
  for (let i = n - 1; i >= 0; i--) { const dia = diaDeBrasilia(agora - i * DIA); serie.push({ dia, ...(mapaDia.get(dia) || { entradas: 0, cadastros: 0 }) }); }
  const por = new Map();
  for (const r of results || []) {
    const o = por.get(r.origem) || { origem: r.origem, entradas: 0, cadastros: 0 };
    if (r.etapa === "entrada") o.entradas += r.total; else if (r.etapa === "cadastro") o.cadastros += r.total;
    por.set(r.origem, o);
  }
  const origens = [...por.values()]
    .map((o) => ({ ...o, taxa: o.entradas ? Math.round((o.cadastros / o.entradas) * 1000) / 10 : null }))
    .sort((a, b) => b.cadastros - a.cadastros || b.entradas - a.entradas);
  const pg = await env.DB.prepare("SELECT COUNT(*) AS n FROM pagamentos WHERE status IN ('pago','liberado') AND atualizado >= ?").bind(inicio).first();
  const entradas = origens.reduce((a, o) => a + o.entradas, 0);
  const cadastros = origens.reduce((a, o) => a + o.cadastros, 0);
  return { dias: n, desde, entradas, cadastros, pagamentos: (pg && pg.n) || 0, taxa: entradas ? Math.round((cadastros / entradas) * 1000) / 10 : null, origens, serie };
}

export async function limparFunil(env, agora = Date.now()) {
  await env.DB.prepare("DELETE FROM funil_diario WHERE dia < ?").bind(diaDeBrasilia(agora - 400 * DIA)).run();
}
