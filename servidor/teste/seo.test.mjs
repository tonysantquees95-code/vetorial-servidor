// SEO do site: tudo aponta para o endereço-base único (scripts/site-url.mjs).
// Se alguém trocar a constante e esquecer de rodar scripts/aplicar-seo.mjs,
// este teste falha apontando os arquivos que ficaram para trás.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_URL } from "../../scripts/site-url.mjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const site = join(raiz, "site");
const base = SITE_URL.replace(/\/$/, "");
const ler = (nome) => readFileSync(join(site, nome), "utf8");

// Páginas públicas indexáveis (as do sitemap).
const PUBLICAS = [
  "index.html", "suite.html", "enterprises.html", "gaming.html", "gratis.html",
  "aprender.html", "quem-somos.html", "seguranca.html", "termos.html",
  "privacidade.html", "mayvis-ai.html", "15-browser.html", "vlop-clean.html", "royalhub.html",
  "vyntenial.html", "voxix.html", "vibemusic-hub.html", "mudanux.html", "escala-inteligente.html",
];
const APPS = {
  "index.html": "Mayvis AI", "mayvis-ai.html": "Mayvis AI",
  "vlop-clean.html": "Vlop Clean",
  "15-browser.html": "15 Browser", "royalhub.html": "RoyalHub",
  "vyntenial.html": "Vyntenial", "voxix.html": "Voxix",
  "vibemusic-hub.html": "VibeMusic Hub", "mudanux.html": "Mudanux",
  "escala-inteligente.html": "Escala Inteligente",
};

function meta(html, chave) {
  return html.match(new RegExp(`<meta (?:property|name)="${chave}" content="([^"]*)">`))?.[1];
}
function jsonLd(html) {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : null;
}

test("páginas públicas: canonical/OG/Twitter absolutos no endereço-base", () => {
  for (const nome of PUBLICAS) {
    const html = ler(nome);
    const caminho = nome === "index.html" ? "/" : `/${nome}`;
    assert.equal(
      html.match(/<link rel="canonical" href="([^"]*)">/)?.[1], base + caminho, nome);
    assert.equal(meta(html, "og:url"), base + caminho, nome);
    assert.equal(meta(html, "og:type"), "website", nome);
    assert.equal(meta(html, "og:locale"), "pt_BR", nome);
    assert.equal(meta(html, "og:site_name"), "Vetorial Tech", nome);
    for (const chave of ["og:title", "og:description", "twitter:title", "twitter:description"]) {
      assert.ok(meta(html, chave), `${nome}: falta ${chave}`);
    }
    for (const chave of ["og:image", "twitter:image"]) {
      assert.ok(meta(html, chave)?.startsWith(`${base}/`), `${nome}: ${chave} não é absoluta na base`);
    }
    assert.ok(meta(html, "twitter:card"), `${nome}: falta twitter:card`);
    const descricao = meta(html, "description") || "";
    assert.ok(descricao.length >= 70 && descricao.length <= 160,
      `${nome}: description com ${descricao.length} caracteres`);
  }
});

test("og:title é o título da própria página (regressão do Vyntenial)", () => {
  for (const nome of PUBLICAS) {
    const html = ler(nome);
    const titulo = html.match(/<title>([^<]*)<\/title>/)?.[1];
    assert.equal(meta(html, "og:title"), titulo, nome);
    assert.equal(meta(html, "twitter:title"), titulo, nome);
  }
});

test("nenhum resíduo do domínio antigo no site", () => {
  for (const nome of readdirSync(site)) {
    if (!/\.(html|txt|xml)$/.test(nome)) continue;
    assert.ok(!ler(nome).includes("vetorial.tech"), `${nome} ainda cita vetorial.tech`);
  }
});

test("JSON-LD: apps principais e FAQ espelhando as perguntas visíveis", () => {
  for (const [nome, app] of Object.entries(APPS)) {
    const dados = jsonLd(ler(nome));
    assert.ok(dados, `${nome}: sem JSON-LD`);
    const tipos = dados["@graph"].map((x) => x["@type"]);
    const software = dados["@graph"].find((x) => x["@type"] === "SoftwareApplication");
    assert.equal(software?.name, app, nome);
    assert.ok(software.url.startsWith(`${base}/`), `${nome}: url do app fora da base`);
    assert.ok(!JSON.stringify(dados).includes("aggregateRating"), `${nome}: avaliação inventada`);
    // Toda página de app tem FAQ visível; o FAQPage tem de acompanhar.
    assert.ok(tipos.includes("FAQPage"), `${nome}: sem FAQPage`);
    const faq = dados["@graph"].find((x) => x["@type"] === "FAQPage");
    for (const q of faq.mainEntity) {
      assert.ok(ler(nome).includes(q.name), `${nome}: pergunta do schema não está visível: ${q.name}`);
      assert.ok(q.acceptedAnswer.text.length > 10, `${nome}: resposta vazia no schema`);
    }
  }
  const home = jsonLd(ler("index.html"))["@graph"].map((x) => x["@type"]);
  assert.ok(home.includes("Organization") && home.includes("WebSite"), "home sem Organization/WebSite");
});

test("robots e sitemap na base; conta/assinar fora do índice pelo noindex", () => {
  const robots = ler("robots.txt");
  assert.ok(robots.includes(`Sitemap: ${base}/sitemap.xml`));
  // Sem Disallow: o robô precisa ler o noindex dessas páginas.
  assert.ok(!/^Disallow:/m.test(robots), "robots voltou a bloquear conta/assinar");
  for (const nome of ["conta.html", "assinar.html"]) {
    assert.match(ler(nome), /<meta name="robots" content="noindex">/, nome);
  }
  const locs = [...ler("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, PUBLICAS.length);
  for (const loc of locs) assert.ok(loc.startsWith(`${base}/`), `sitemap fora da base: ${loc}`);
});
