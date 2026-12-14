# Servidor da Vetorial Tech

Cloudflare Worker + banco D1 que atende todos os aplicativos da Vetorial Tech (Mayvis AI, Vlop Clean, RoyalHub, 15 Browser, Vyntenial, DeepNux, Vetorial Drive, Voxix e o Painel Dev):
Vetorial ID (conta e login), IA da Mayvis AI, saves do RoyalHub, Voxix ao vivo, canal de atualização dos apps, assinatura permanente dos APKs e o site (`site/`).

- `servidor/` — o Worker (código, migrações do banco e testes).
- `site/` — o site de vendas e as páginas da conta, servidos pelo próprio Worker. A Mayvis web (`site/app`) é montada na publicação a partir do mayvis-ai.
- `.github/workflows/servidor.yml` — publica no Cloudflare a cada mudança em `servidor/`, `site/` ou no próprio fluxo.

Os apps continuam falando com o mesmo endereço (`venus-servidor.tonysantquees95.workers.dev`).

## SEO: endereço-base do site

Canonical, Open Graph, Twitter Card, JSON-LD, `sitemap.xml` e `robots.txt` apontam para o endereço-base único de `scripts/site-url.mjs` (hoje o `workers.dev`, que é onde o site responde). Para trocar — por exemplo, no dia em que o domínio próprio estiver ligado ao Worker — mude só essa constante e rode `node scripts/aplicar-seo.mjs`, que reescreve as páginas públicas, o sitemap e o robots. O teste `servidor/teste/seo.test.mjs` falha se algum arquivo ficar apontando para o endereço antigo.
