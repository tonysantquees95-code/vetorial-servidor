// CORS: só origens conhecidas da suíte + as da lista ORIGENS_PERMITIDAS (separadas por vírgula).
// "*" na lista libera tudo (não recomendado). Sem Origin (app nativo, curl) não é CORS: passa sem cabeçalho.
const METODOS = "GET, POST, OPTIONS";
const CABECALHOS = "content-type, authorization, x-venus-escopo";
const EXPOSTOS = "x-venus-provedor, x-venus-cache";

// Origens reais de hoje: Painel Dev (GitHub Pages e desktop), o próprio site/Worker, apps
// Capacitor/Tauri/Electron e o domínio oficial (quando ligar, já está liberado).
export const ORIGENS_DA_SUITE = [
  "https://tonysantquees95-code.github.io",
  "https://venus-servidor.tonysantquees95.workers.dev",
  "https://vetorial.tech",
  "https://www.vetorial.tech",
  "app://venus",
  "https://localhost",
  "capacitor://localhost",
  "http://localhost",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
];
// Desenvolvimento local em qualquer porta (vite, wrangler dev): só a própria máquina.
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const origensPermitidas = (env) =>
  [...ORIGENS_DA_SUITE, ...String(env?.ORIGENS_PERMITIDAS ?? "").split(",").map((s) => s.trim()).filter(Boolean)];

/** Sem cabeçalho Origin (chamada de servidor, curl) passa; o navegador sempre envia.
 *  `propria` é a origem do próprio Worker (o site chamando a própria API). */
export function origemOk(origem, env, propria = "") {
  if (!origem) return true;
  if (propria && origem === propria) return true;
  if (LOCAL.test(origem)) return true;
  const lista = origensPermitidas(env);
  return lista.includes("*") || lista.includes(origem);
}

function cabecalhosCors(origem, env, propria) {
  const h = { vary: "Origin" };
  if (origem && origemOk(origem, env, propria)) {
    h["access-control-allow-origin"] = origensPermitidas(env).includes("*") ? "*" : origem;
    h["access-control-expose-headers"] = EXPOSTOS;
  }
  return h;
}

export function preflight(origem, env, { propria = "", metodos = METODOS } = {}) {
  if (!origem || !origemOk(origem, env, propria)) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      ...cabecalhosCors(origem, env, propria),
      "access-control-allow-methods": metodos,
      "access-control-allow-headers": CABECALHOS,
      "access-control-max-age": "86400"
    }
  });
}

export function comCors(resposta, origem, env, propria = "") {
  const r = new Response(resposta.body, resposta); // copia com cabeçalhos mutáveis
  // tira um eventual "*" antigo: quem manda é a lista de origens
  r.headers.delete("access-control-allow-origin");
  r.headers.delete("access-control-allow-headers");
  r.headers.delete("access-control-allow-methods");
  for (const [k, v] of Object.entries(cabecalhosCors(origem, env, propria))) r.headers.set(k, v);
  return r;
}
