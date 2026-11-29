// A página pública /m/<nome>: desenhada no servidor pelo mesmo gerador da prévia, com tudo escapado.
// O único script é o nosso /criar/publico.js (categorias, pedido e mensagem pronta para o WhatsApp).
import { esc, montarSite } from "../../../site/criar/modelos.mjs";

const CSP = "default-src 'none'; script-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const FONTES = "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Cormorant+Garamond:ital,wght@0,500;0,700;1,500&family=Manrope:wght@400;600;800&family=Playfair+Display:ital,wght@0,700;0,900;1,700&display=swap";
const resposta = (corpo, status, cache) => new Response(corpo, { status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": cache } });

export function paginaDoSite(p, { slug, whats }) {
  const url = (r) => (r.startsWith("f:") ? `/m/${slug}/f/${r.slice(2)}` : `/criar/${r}`);
  const html = montarSite(p, p.nome, url);
  const descricao = esc(p.t.texto || p.nome);
  // sem cache: a pausa precisa valer na hora
  return resposta(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(p.nome)}</title><meta name="description" content="${descricao}"><meta property="og:title" content="${esc(p.nome)}"><meta property="og:description" content="${descricao}">
<link rel="stylesheet" href="${FONTES.replace(/&/g, "&amp;")}"><link rel="stylesheet" href="/criar/site.css"><link rel="stylesheet" href="/criar/publico.css"></head>
<body data-whats="${esc(whats)}" data-loja="${esc(p.nome)}" data-ramo="${p.modelo}" data-saudacao="${esc(p.t.saudacao || "Olá! Vi o site e quero saber mais.")}">
${html}
<button type="button" id="pedido" hidden></button>
<noscript><p class="sem-js"><a href="https://wa.me/${esc(whats)}">Falar pelo WhatsApp</a></p></noscript>
<script src="/criar/publico.js"></script></body></html>`, 200, "no-store");
}

const aviso = (titulo, texto, status) => resposta(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titulo}</title></head><body style="font-family:system-ui,sans-serif;background:#0b0714;color:#f8f4ff;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:20px"><div><h1>${titulo}</h1><p>${texto}</p></div></body></html>`, status, "no-store");
export const paginaPausada = () => aviso("Site pausado", "Este site está temporariamente fora do ar.", 404);
export const paginaNaoAchei = () => aviso("Site não encontrado", "O endereço pode estar errado ou o site saiu do ar.", 404);
