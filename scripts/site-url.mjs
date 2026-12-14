// Endereço-base público do site — ÚNICA fonte para canonical, Open Graph,
// Twitter Card, sitemap.xml, robots.txt e JSON-LD (ver scripts/aplicar-seo.mjs).
//
// Hoje é o endereço real no ar (workers.dev), para o Google indexar o site
// onde ele de fato responde. No dia em que o domínio próprio estiver ligado
// ao Worker, troque SÓ esta constante e rode `node scripts/aplicar-seo.mjs`:
// o script reescreve todas as páginas públicas, o sitemap e o robots.
// O teste servidor/teste/seo.test.mjs falha se algum arquivo ficar para trás.
export const SITE_URL = "https://venus-servidor.tonysantquees95.workers.dev";
