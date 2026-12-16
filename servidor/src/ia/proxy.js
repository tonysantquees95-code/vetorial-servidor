// IA da Mayvis AI para os apps: rota compatível com a da OpenAI/Groq, só para quem está logado no Vetorial ID.
// O app não guarda chave nenhuma de IA: manda o pedido para cá com o token do Vetorial ID, e a chave da Groq fica só no servidor.
//
//   GET  /ia/v1/models
//   POST /ia/v1/chat/completions   (mesmo corpo da OpenAI: messages, tools, response_format…)
//   POST /ia/v1/pesquisa           { "pergunta": "..." } → pesquisa na internet pelo Tavily (a mesma da conversa do site)
import { validarSessao } from "../id/conta.js";
import { contaComAcesso, MSG_SEM_ACESSO } from "../id/acesso.js";
import { chavesGemini, trocaDeChave } from "./chaves.js";
import { comPrazo } from "../prazo.js";
import { pesquisarNaWeb } from "../chat.js";

const GROQ = "https://api.groq.com/openai/v1";
export const MODELOS = [
  "openai/gpt-oss-120b",
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-20b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "meta-llama/llama-4-maverick-17b-128e-instruct",
];
const MAX_CORPO = 6 * 1024 * 1024;
const MAX_SAIDA = 4096;
const CAMPOS = ["model", "messages", "tools", "tool_choice", "temperature", "top_p", "max_tokens", "max_completion_tokens", "response_format", "reasoning_effort", "stop", "seed"];

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const erro = (status, mensagem) => json({ error: { message: mensagem } }, status);

const GEMINI = "https://generativelanguage.googleapis.com/v1beta";
const PREFIXO_GEMINI = "/ia/gemini/";
// só as chamadas que o app usa: texto/PDF/áudio/foto (generateContent) e memória (embeddings)
const GEMINI_PERMITIDO = /^models\/[A-Za-z0-9._-]{1,80}:(generateContent|batchEmbedContents|embedContent)$/;
const MAX_CORPO_GEMINI = 24 * 1024 * 1024; // PDF e áudio vão em base64

const PESQUISA = "/ia/v1/pesquisa";
export const ehRotaDaIA = (caminho) => caminho === "/ia/v1/models" || caminho === "/ia/v1/chat/completions" || caminho === PESQUISA || caminho.startsWith(PREFIXO_GEMINI);

export async function tratarProxyIA(req, env, ctx, caminho, { validar = validarSessao } = {}) {
  let quem;
  try {
    quem = await validar(env, req);
  } catch (e) {
    return erro(e?.status === 409 ? 409 : 401, e?.message || "Entre de novo com o seu Vetorial ID.");
  }
  if (!(await contaComAcesso(env, quem.usuario))) return erro(402, MSG_SEM_ACESSO);
  if (env.LIMITADOR) {
    const { success } = await env.LIMITADOR.limit({ key: `ia:${quem.usuario.id}` });
    if (!success) return erro(429, "Muitas perguntas seguidas. Espere um instante.");
  }
  if (caminho.startsWith(PREFIXO_GEMINI)) return await tratarGemini(req, env, caminho.slice(PREFIXO_GEMINI.length));
  if (caminho === PESQUISA) return await tratarPesquisa(req, env);
  if (req.method === "GET" && caminho === "/ia/v1/models") return json({ object: "list", data: MODELOS.map((id) => ({ id, object: "model" })) });
  if (req.method !== "POST" || caminho !== "/ia/v1/chat/completions") return erro(405, "Método não permitido.");
  if (!env.GROQ_API_KEY) return erro(503, "A IA do servidor não está configurada.");

  const declarado = Number(req.headers.get("content-length") ?? 0);
  if (declarado > MAX_CORPO) return erro(413, "Pedido grande demais.");
  const bruto = await req.text();
  if (bruto.length > MAX_CORPO) return erro(413, "Pedido grande demais.");
  let corpo;
  try { corpo = JSON.parse(bruto); } catch { return erro(400, "JSON inválido."); }
  if (!corpo || typeof corpo !== "object" || !Array.isArray(corpo.messages) || corpo.messages.length === 0 || corpo.messages.length > 200) return erro(400, "Envie as mensagens.");
  if (!MODELOS.includes(corpo.model)) return erro(404, `model ${String(corpo.model).slice(0, 60)} not found`);

  const saida = {};
  for (const c of CAMPOS) if (corpo[c] !== undefined) saida[c] = corpo[c];
  // em fluxo (SSE) só quando o app pede: o corpo da Groq passa direto, sem esperar a resposta inteira
  saida.stream = corpo.stream === true;
  if (typeof saida.max_tokens === "number") saida.max_tokens = Math.min(saida.max_tokens, MAX_SAIDA);
  if (typeof saida.max_completion_tokens === "number") saida.max_completion_tokens = Math.min(saida.max_completion_tokens, MAX_SAIDA);
  if (saida.max_tokens === undefined && saida.max_completion_tokens === undefined) saida.max_completion_tokens = MAX_SAIDA;

  let r;
  try {
    r = await comPrazo(`${GROQ}/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify(saida) }, 90000);
  } catch {
    return erro(502, "Não consegui falar com a IA agora.");
  }
  // devolve o status e o corpo como vieram (429 vira "limite" no app, que tenta outro modelo)
  return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "application/json", "cache-control": "no-store" } });
}

// Pesquisa na internet para os apps (o Marvin): o Tavily com a chave do servidor, a mesma da conversa do site.
// Devolve a resposta curta e as fontes; o app passa isso para a IA, que responde à pessoa.
async function tratarPesquisa(req, env) {
  if (req.method !== "POST") return erro(405, "Método não permitido.");
  if (!env.TAVILY_API_KEY) return erro(503, "A pesquisa do servidor não está configurada.");
  let corpo;
  try { corpo = JSON.parse((await req.text()).slice(0, 4000)); } catch { return erro(400, "JSON inválido."); }
  const pergunta = typeof corpo?.pergunta === "string" ? corpo.pergunta.trim() : "";
  if (!pergunta) return erro(400, "Envie a pergunta.");
  try {
    const r = await pesquisarNaWeb(pergunta.slice(0, 400), env);
    return json({ resposta: r.answer || "", fontes: r.results.slice(0, 5).map((x) => ({ titulo: String(x.title || "").slice(0, 200), url: String(x.url || "").slice(0, 500), trecho: String(x.content || "").slice(0, 600) })) });
  } catch (e) {
    const status = e?.status === 429 ? 429 : 502;
    return erro(status, status === 429 ? "A pesquisa chegou ao limite agora. Tente daqui a pouco." : "Não consegui pesquisar na internet agora.");
  }
}

// Gemini da Mayvis AI: o app manda o pedido do Gemini como sempre, mas para cá, com o token do Vetorial ID;
// a chave do Google fica só no servidor. Serve PDF, áudio, foto, busca em notas e memória (embeddings).
async function tratarGemini(req, env, caminho) {
  const chaves = chavesGemini(env);
  if (!chaves.length) return erro(503, "O Gemini do servidor não está configurado.");
  if (req.method === "GET" && caminho === "models") {
    const r = await comPrazo(`${GEMINI}/models?pageSize=200`, { headers: { "x-goog-api-key": chaves[0] } }, 15000).catch(() => null);
    if (!r) return erro(502, "Não consegui falar com o Gemini agora.");
    return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "application/json", "cache-control": "no-store" } });
  }
  if (req.method !== "POST" || !GEMINI_PERMITIDO.test(caminho)) return erro(404, "Rota do Gemini não permitida.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_CORPO_GEMINI) return erro(413, "Arquivo grande demais.");
  const bruto = await req.arrayBuffer();
  if (bruto.byteLength > MAX_CORPO_GEMINI) return erro(413, "Arquivo grande demais.");
  let r;
  for (const chave of chaves) {
    try {
      r = await comPrazo(`${GEMINI}/${caminho}`, { method: "POST", headers: { "x-goog-api-key": chave, "content-type": "application/json" }, body: bruto }, 120000);
    } catch {
      r = undefined;
      continue;
    }
    if (!trocaDeChave(r.status)) break; // ok ou erro do pedido: não adianta trocar de chave
  }
  if (!r) return erro(502, "Não consegui falar com o Gemini agora.");
  return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "application/json", "cache-control": "no-store" } });
}
