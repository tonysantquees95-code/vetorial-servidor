// Aplica o SEO das páginas públicas a partir de scripts/site-url.mjs.
//
// O site é estático (servido como assets pelo Worker), então canonical/OG/
// JSON-LD precisam estar escritos no HTML que o robô lê — não dá para montar
// no navegador. Este script é a forma de manter tudo vindo de uma constante
// só: ele reescreve, de forma idempotente (rodar de novo não muda nada),
//   - canonical, og:* e twitter:* das páginas públicas (URLs absolutas);
//   - o JSON-LD (Organization/WebSite na home, SoftwareApplication dos apps
//     principais e FAQPage a partir das perguntas visíveis na página);
//   - site/sitemap.xml e site/robots.txt;
//   - o canonical das páginas-ponte antigas (noindex, só troca a base);
//   - o endereço citado no texto visível da home ("Confira se você está em …").
//
// Troca de domínio: mude SITE_URL em scripts/site-url.mjs e rode
// `node scripts/aplicar-seo.mjs`. Nada aqui inventa preço ou avaliação:
// os preços do JSON-LD são os já publicados nas páginas (Mayvis AI e
// Vlop Clean pagos; os demais grátis, como o texto das páginas diz).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_URL } from "./site-url.mjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(raiz, "site");
const base = SITE_URL.replace(/\/$/, "");

// Páginas públicas indexáveis (as mesmas do sitemap), com a imagem de
// compartilhamento atual de cada uma (conferida em identidade-visual).
// `descricao` só onde a atual era fraca ou longa demais (auditoria SEO
// 2026-12-13); nas outras vale a meta description já publicada.
const PAGINAS = [
  { arquivo: "index.html", caminho: "/", imagem: "logo-vetorial.png" },
  {
    arquivo: "suite.html", caminho: "/suite.html", imagem: "logo-vetorial.png",
    descricao: "Conheça a Suíte Vetorial: Mayvis AI, Vlop Clean, Vyntenial, 15 Browser, RoyalHub, Voxix e VibeMusic Hub, ligados pelo Vetorial ID.",
  },
  {
    arquivo: "enterprises.html", caminho: "/enterprises.html", imagem: "logo-oficial.png",
    descricao: "A Vetorial Enterprises reúne Mayvis AI, Vyntenial, Vlop Clean e 15 Browser Pro: assistente de IA, caixa, documentos e navegador, com uma conta só.",
  },
  { arquivo: "gaming.html", caminho: "/gaming.html", imagem: "logo-oficial.png" },
  { arquivo: "gratis.html", caminho: "/gratis.html", imagem: "logo-oficial.png" },
  { arquivo: "aprender.html", caminho: "/aprender.html", imagem: "video/aprender-site.jpg" },
  { arquivo: "quem-somos.html", caminho: "/quem-somos.html", imagem: "logo-vetorial.png" },
  { arquivo: "seguranca.html", caminho: "/seguranca.html", imagem: "logo-vetorial.png" },
  { arquivo: "termos.html", caminho: "/termos.html", imagem: "logo-vetorial.png" },
  { arquivo: "privacidade.html", caminho: "/privacidade.html", imagem: "logo-vetorial.png" },
  { arquivo: "mayvis-ai.html", caminho: "/mayvis-ai.html", imagem: "icone/venus.png" },
  {
    arquivo: "15-browser.html", caminho: "/15-browser.html", imagem: "icone/velox.png",
    descricao: "O 15 Browser é o navegador da Vetorial Tech em duas edições, Gaming e Pro, com bloqueio de anúncios e cofre de senhas. Grátis para Android e Windows.",
  },
  { arquivo: "vlop-clean.html", caminho: "/vlop-clean.html", imagem: "icone/vindex.png" },
  { arquivo: "royalhub.html", caminho: "/royalhub.html", imagem: "icone/vortex.png" },
  {
    arquivo: "vyntenial.html", caminho: "/vyntenial.html", imagem: "icone-vyntem.png",
    descricao: "O Vyntenial é o app de finanças da Vetorial Tech: lance gastos por texto ou foto da nota, veja para onde vai o dinheiro e converse com a IA. Grátis.",
  },
  { arquivo: "voxix.html", caminho: "/voxix.html", imagem: "icone/voxix.png" },
  {
    arquivo: "vibemusic-hub.html", caminho: "/vibemusic-hub.html", imagem: "icone-vibemusic.svg",
    descricao: "O VibeMusic Hub reúne os players web oficiais de oito streamings de música numa janela só no Linux, com sessões separadas por serviço e conta. Grátis.",
  },
];

// SoftwareApplication dos apps principais. Preço = o já publicado na página
// do app/home; grátis = "0", como o texto das páginas afirma.
const APPS = {
  "index.html": {
    name: "Mayvis AI", applicationCategory: "BusinessApplication",
    operatingSystem: "Android, Windows, macOS, Web", preco: "49.90",
    descricao: "Assistente comercial da Vetorial Tech para a sua loja: ajuda a responder clientes, com site ou vitrine, catálogo, estoque e pagamentos.",
  },
  "mayvis-ai.html": {
    name: "Mayvis AI", applicationCategory: "BusinessApplication",
    operatingSystem: "Android, Windows, macOS, Web", preco: "49.90",
    descricao: "Assistente comercial da Vetorial Tech para a sua loja: ajuda a responder clientes, com site ou vitrine, catálogo, estoque e pagamentos.",
  },
  "vlop-clean.html": {
    name: "Vlop Clean", applicationCategory: "UtilitiesApplication",
    operatingSystem: "Android, Windows, Linux", preco: "34.90",
  },
  "15-browser.html": {
    name: "15 Browser", applicationCategory: "BrowserApplication",
    operatingSystem: "Android, Windows", preco: "0",
  },
  "royalhub.html": {
    name: "RoyalHub", applicationCategory: "GameApplication",
    operatingSystem: "Android, Windows", preco: "0",
  },
  "vyntenial.html": {
    name: "Vyntenial", applicationCategory: "FinanceApplication",
    operatingSystem: "Android, Windows", preco: "0",
  },
  "voxix.html": {
    name: "Voxix", applicationCategory: "CommunicationApplication",
    operatingSystem: "Android, Windows", preco: "0",
  },
  "vibemusic-hub.html": {
    name: "VibeMusic Hub", applicationCategory: "MultimediaApplication",
    operatingSystem: "Linux", preco: "0", downloadUrl: "/vibemusic",
    license: "https://www.apache.org/licenses/LICENSE-2.0",
  },
};

// Páginas-ponte de nomes antigos: continuam noindex com refresh; só o
// canonical acompanha a base. (URL limpa/301 fica para outra decisão.)
const PONTES = [
  "hyperion.html", "valtym.html", "velox.html", "veltrix.html",
  "vexy-search.html", "vindex.html", "vindexial.html", "vixial.html",
  "vortex.html", "vortexial.html", "vyntem.html",
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const texto = (html) => html
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/\s+/g, " ").trim();

// FAQ visível da página: <details> cuja pergunta (summary) termina em "?".
// O menu de navegação também usa <details>, mas sem "?" — fica de fora.
function faqVisivel(html) {
  const perguntas = [];
  for (const [, dentro] of html.matchAll(/<details[^>]*>([\s\S]*?)<\/details>/g)) {
    const m = dentro.match(/<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*)/);
    if (!m) continue;
    const pergunta = texto(m[1]);
    const resposta = texto(m[2]);
    if (pergunta.endsWith("?") && resposta) perguntas.push({ pergunta, resposta });
  }
  return perguntas;
}

function jsonLd(pagina, descricao, html) {
  const url = base + pagina.caminho;
  const grafo = [];
  if (pagina.arquivo === "index.html") {
    grafo.push({
      "@type": "Organization", name: "Vetorial Tech", url: `${base}/`,
      logo: `${base}/logo-oficial.png`, email: "vetorialtech.dev@gmail.com",
      sameAs: ["https://www.instagram.com/vetorial_tech/"],
    });
    grafo.push({
      "@type": "WebSite", name: "Vetorial Tech", url: `${base}/`, inLanguage: "pt-BR",
      publisher: { "@type": "Organization", name: "Vetorial Tech", url: `${base}/` },
    });
  }
  const app = APPS[pagina.arquivo];
  if (app) {
    grafo.push({
      "@type": "SoftwareApplication", name: app.name,
      applicationCategory: app.applicationCategory, operatingSystem: app.operatingSystem,
      description: app.descricao || descricao, url, image: `${base}/${pagina.imagem}`,
      author: { "@type": "Organization", name: "Vetorial Tech", url: `${base}/` },
      offers: { "@type": "Offer", price: app.preco, priceCurrency: "BRL" },
      isAccessibleForFree: app.preco === "0",
      ...(app.downloadUrl ? { downloadUrl: base + app.downloadUrl } : {}),
      ...(app.license ? { license: app.license } : {}),
    });
  }
  const faq = faqVisivel(html);
  if (faq.length) {
    grafo.push({
      "@type": "FAQPage",
      mainEntity: faq.map(({ pergunta, resposta }) => ({
        "@type": "Question", name: pergunta,
        acceptedAnswer: { "@type": "Answer", text: resposta },
      })),
    });
  }
  if (!grafo.length) return "";
  const dados = { "@context": "https://schema.org", "@graph": grafo };
  return `<script type="application/ld+json">${JSON.stringify(dados)}</script>\n`;
}

function aplicarPagina(pagina) {
  const caminhoArquivo = join(site, pagina.arquivo);
  let html = readFileSync(caminhoArquivo, "utf8");
  const titulo = texto(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "");
  if (!titulo) throw new Error(`${pagina.arquivo}: sem <title>`);
  const descricao = pagina.descricao
    || html.match(/<meta name="description" content="([^"]*)">/)?.[1];
  if (!descricao) throw new Error(`${pagina.arquivo}: sem meta description`);

  // Description (reescreve a fraca/longa; nas outras, mantém a publicada).
  html = html.replace(
    /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${esc(descricao)}">`,
  );

  // Remove o bloco de SEO anterior (canonical/OG/Twitter/JSON-LD) para
  // reinserir padronizado — é o que torna o script idempotente e corrige
  // de quebra og:title errado e OG incompleto.
  html = html
    .replace(/<link rel="canonical"[^>]*>\n?/g, "")
    .replace(/<meta property="og:[^"]*"[^>]*>\n?/g, "")
    .replace(/<meta name="twitter:[^"]*"[^>]*>\n?/g, "")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/g, "");

  const url = base + pagina.caminho;
  const imagem = `${base}/${pagina.imagem}`;
  const bloco = [
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:locale" content="pt_BR">`,
    `<meta property="og:site_name" content="Vetorial Tech">`,
    `<meta property="og:title" content="${esc(titulo)}">`,
    `<meta property="og:description" content="${esc(descricao)}">`,
    `<meta property="og:image" content="${imagem}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(titulo)}">`,
    `<meta name="twitter:description" content="${esc(descricao)}">`,
    `<meta name="twitter:image" content="${imagem}">`,
    jsonLd(pagina, descricao, html).trimEnd(),
  ].filter(Boolean).join("\n") + "\n";

  // Insere antes do favicon (ou do </head>), sem mexer no resto da página.
  if (html.includes('<link rel="icon"')) html = html.replace('<link rel="icon"', `${bloco}<link rel="icon"`);
  else html = html.replace("</head>", `${bloco}</head>`);

  // Endereço citado no texto visível acompanha a base (home).
  html = html.replace(
    /Confira se você está em [^\s<]+ antes de continuar/,
    `Confira se você está em ${new URL(base).host} antes de continuar`,
  );

  writeFileSync(caminhoArquivo, html);
  return pagina.arquivo;
}

for (const pagina of PAGINAS) console.log("seo:", aplicarPagina(pagina));

for (const ponte of PONTES) {
  const caminhoArquivo = join(site, ponte);
  const html = readFileSync(caminhoArquivo, "utf8")
    .replace(/(<link rel="canonical" href=")https?:\/\/[^/"]+/, `$1${base}`);
  writeFileSync(caminhoArquivo, html);
  console.log("seo (ponte):", ponte);
}

// robots.txt: conta/assinar saem do índice pelo noindex das próprias
// páginas. Sem Disallow, o robô lê o noindex e a URL não aparece nem como
// "só o link" (com Disallow ele não leria o noindex).
writeFileSync(join(site, "robots.txt"),
  `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
console.log("seo: robots.txt");

writeFileSync(join(site, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
  + PAGINAS.map((p) => `<url><loc>${base}${p.caminho}</loc></url>`).join("\n")
  + `\n</urlset>\n`);
console.log("seo: sitemap.xml");
