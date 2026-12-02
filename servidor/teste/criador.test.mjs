import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { cadastrar, entrar } from "../src/id/conta.js";
import { apagarConta } from "../src/id/apagar.js";
import { tratarCriador, apagarProjetosVencidos } from "../src/criador/rotas.js";
import { normalizarProjeto, imagemValida } from "../src/criador/projeto.js";
import { M, textosDe, montarSite, docValido } from "../../site/criar/modelos.mjs";
import { existsSync, readFileSync } from "node:fs";

process.removeAllListeners("warning");
const DIA = 86_400_000;
const T0 = Date.now();
const XSS = `<script>alert(1)</script>"><img src=x onerror=alert(1)>`;
const ENV = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123", ORIGENS_PERMITIDAS: "https://app.exemplo" });
const disp = (n) => ({ id: `aparelho-${n}-xxxxxxxx`, nome: "Navegador", plataforma: "web" });
async function conta(env, email = "ana@exemplo.com") {
  const r = await cadastrar(env, { email, senha: "senha-forte-1", nome: "Ana", dispositivo: disp(email), origem: "site" }, T0);
  return { token: r.token, id: r.usuario.id, email };
}
const entrarNaVenus = (env, c, agora = T0) => entrar(env, { email: c.email, senha: "senha-forte-1", dispositivo: disp(`venus-${c.email}`), app: "venus", origem: "app" }, agora);
async function chamar(env, metodo, caminho, { c, corpo, raw, agora = T0 } = {}) {
  const url = new URL("https://v.test" + caminho);
  const r = await tratarCriador(new Request(url, { method: metodo, headers: { ...(c ? { authorization: `Bearer ${c.token}` } : {}), "content-type": "application/json" }, body: raw ?? (corpo ? JSON.stringify(corpo) : undefined) }), env, url, url.pathname, agora);
  const tx = await r.text();
  let j = null; try { j = JSON.parse(tx); } catch { /* página */ }
  return { s: r.status, j, tx, h: r.headers };
}
const JPEG = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0) + "x".repeat(60));
const projeto = (extra = {}) => ({ modelo: "comida", nome: "Pizza da Ana", zap: "(51) 99999-8888", t: textosDe("comida"), itens: M.comida.itens, capa: "foto", cor: "orig", logo: { marca: "s:Pizza" }, ...extra });
const salvar = (env, c, p = projeto(), agora = T0) => chamar(env, "PUT", "/criador/projeto", { c, corpo: { projeto: p }, agora });
const publicar = (env, c, agora = T0, corpo = { conferi: true }) => chamar(env, "POST", "/criador/publicar", { c, corpo, agora });
async function enviarFoto(env, c) { const r = await chamar(env, "POST", "/criador/foto", { c, corpo: { dados: JPEG } }); assert.equal(r.s, 201); return r.j.foto; }

test("as fotos de exemplo dos 5 modelos estão no site", () => {
  for (const m of Object.values(M)) for (const f of [m.capa, ...m.itens.map((i) => i.img)]) assert.ok(existsSync(new URL(`../../site/criar/${f}`, import.meta.url)), f);
});

test("os 5 modelos desenham no servidor e escapam tudo que a pessoa escreve", () => {
  for (const k of Object.keys(M)) {
    const sujo = Object.fromEntries(Object.keys(textosDe(k)).map((c) => [c, XSS]));
    const { erros, projeto: p } = normalizarProjeto(projeto({ modelo: k, nome: XSS, t: sujo, itens: [{ nome: XSS, categoria: XSS, desc: XSS, preco: XSS, img: `x" onerror="alert(1)` }], logo: { marca: "meu", letras: XSS, mi: XSS, mc1: `red"><script>`, me: "constructor", mf: "__proto__" }, cor: "__proto__", fonte: "toString", menu: XSS, capa: XSS }));
    assert.deepEqual(erros, [], k);
    const html = montarSite(p, p.nome, (r) => `/criar/${r}`);
    assert.ok(!/<script|<img src=x/i.test(html), k);
    // olhando só dentro das etiquetas, sem os valores entre aspas: nenhum atributo de evento
    for (const [tag] of html.matchAll(/<[a-z][^<>]*>/gi)) assert.ok(!/\son\w+\s*=|javascript:/i.test(tag.replace(/"[^"]*"/g, '""')), `${k}: ${tag}`);
    assert.ok(html.includes("<svg"), k);
  }
});

test("identificação de quem vende: aparece escapada e o documento só sai se os dígitos conferirem", () => {
  assert.equal(docValido("529.982.247-25"), "CPF 529.982.247-25");
  assert.equal(docValido("11222333000181"), "CNPJ 11.222.333/0001-81");
  assert.equal(docValido("12.ABC.345/01DE-35"), "CNPJ 12.ABC.345/01DE-35");
  for (const ruim of ["529.982.247-24", "11111111111", "11222333000180", "abc", ""]) assert.equal(docValido(ruim), "", ruim);
  const { projeto: p } = normalizarProjeto(projeto({ ident: { nome: XSS, doc: "52998224725", endereco: "Rua A, 1", contato: "a@b.com" } }));
  const html = montarSite(p, p.nome, (r) => r);
  assert.ok(html.includes("CPF 529.982.247-25") && !html.includes("<script"));
  const semNada = normalizarProjeto(projeto()).projeto;
  assert.ok(!montarSite(semNada, semNada.nome, (r) => r).includes('class="ident"'));
});

test("o site publicado não carrega nada do Google Fonts", () => {
  for (const f of ["../src/criador/pagina.js", "../../site/criar/index.html", "../../site/index.html"]) assert.ok(!/fonts\.(googleapis|gstatic)/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
  const css = readFileSync(new URL("../../site/fontes/fontes.css", import.meta.url), "utf8");
  for (const [, a] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(existsSync(new URL(`../../site/fontes/${a}`, import.meta.url)), a);
});

test("logo: nunca aceita SVG nem endereço vindo de fora", () => {
  for (const marca of ["<svg onload=alert(1)>", "env", "s:<svg>", "p:999", "javascript:x", "s:__proto__"]) {
    const { projeto: p } = normalizarProjeto(projeto({ logo: { marca, enviado: "data:image/svg+xml,<svg onload=alert(1)>", svg: "<svg/>" } }));
    assert.equal(p.logo.marca, "p:0", marca);
    assert.ok(!JSON.stringify(p.logo).includes("svg"));
  }
  assert.equal(imagemValida(btoa('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')), null);
  assert.equal(imagemValida("data:image/svg+xml;base64," + btoa("<svg/>".repeat(20))), null);
  assert.equal(imagemValida(btoa("GIF89a" + "x".repeat(60))), null);
  assert.equal(imagemValida("A".repeat(400_000)), null);
  assert.equal(imagemValida(JPEG).tipo, "image/jpeg");
});

test("salvar pelo site não gasta o teste e não libera publicar; publicar pede entrada na Valenial AI e conferência", async () => {
  const env = ENV(), a = await conta(env);
  assert.equal((await chamar(env, "GET", "/criador/projeto")).s, 401);
  assert.equal((await salvar(env, undefined)).s, 401);
  assert.equal((await publicar(env, a)).j.codigo, "sem_projeto");
  const s = await salvar(env, a);
  assert.equal(s.s, 200);
  assert.equal(s.j.situacao.entrouNaVenus, false);
  assert.equal(s.j.situacao.testeAindaNaoComecou, true);
  assert.equal(s.j.publicado, false);
  assert.equal((await publicar(env, a)).j.codigo, "entre_na_venus");
  // entrar pela página de login do site não conta
  a.token = (await entrar(env, { email: a.email, senha: "senha-forte-1", dispositivo: disp(a.email), app: "venus", origem: "site" }, T0)).token;
  assert.equal((await publicar(env, a)).j.codigo, "entre_na_venus");
  await entrarNaVenus(env, a);
  assert.equal((await publicar(env, a, T0, {})).j.codigo, "conferir");
  const p = await publicar(env, a);
  assert.equal(p.s, 200, p.tx);
  assert.equal(p.j.link, "https://v.test/m/pizza-da-ana");
  const pag = await chamar(env, "GET", "/m/pizza-da-ana");
  assert.equal(pag.s, 200);
  assert.match(pag.h.get("content-security-policy"), /default-src 'none'; script-src 'self';/);
  assert.ok(pag.tx.includes('data-whats="5551999998888"') && pag.tx.includes("Pizza da Ana") && pag.tx.includes("/criar/img/comida-abertura.webp"));
  assert.ok(!pag.tx.includes("preços fictícios") && !pag.tx.includes("Aqui entram o seu"));
  assert.equal([...pag.tx.matchAll(/<script[^>]*>/g)].map((m) => m[0]).join(), '<script src="/criar/publico.js">');
});

test("incompleto salva, mas não publica", async () => {
  const env = ENV(), a = await conta(env);
  await entrarNaVenus(env, a);
  assert.equal((await salvar(env, a, projeto({ zap: "", itens: [{ nome: "Pizza", preco: "" }] }))).s, 200);
  const r = await publicar(env, a);
  assert.equal(r.j.codigo, "incompleto");
  assert.equal(r.j.erros.length, 2);
  assert.equal((await salvar(env, a, projeto({ modelo: "constructor" }))).s, 400);
  assert.equal((await chamar(env, "PUT", "/criador/projeto", { c: a, raw: "{quebrado" })).s, 400);
  assert.equal((await chamar(env, "PUT", "/criador/projeto", { c: a, raw: "x".repeat(200_000) })).s, 413);
});

test("salvar não muda o site no ar até publicar de novo; o endereço não muda", async () => {
  const env = ENV(), a = await conta(env);
  await entrarNaVenus(env, a);
  await salvar(env, a); await publicar(env, a);
  const r = await salvar(env, a, projeto({ nome: "Cantina Nova" }));
  assert.equal(r.j.mudancasPendentes, true);
  assert.ok((await chamar(env, "GET", "/m/pizza-da-ana")).tx.includes("Pizza da Ana"));
  assert.equal((await publicar(env, a)).j.link, "https://v.test/m/pizza-da-ana");
  assert.ok((await chamar(env, "GET", "/m/pizza-da-ana")).tx.includes("Cantina Nova"));
  assert.equal((await chamar(env, "POST", "/criador/despublicar", { c: a, corpo: {} })).j.publicado, false);
  assert.equal((await chamar(env, "GET", "/m/pizza-da-ana")).s, 404);
});

test("pausa depois dos 7 dias, volta com assinatura; plano só do Vindexial não mantém no ar", async () => {
  const env = ENV(), a = await conta(env);
  await entrarNaVenus(env, a);
  await salvar(env, a); await publicar(env, a);
  assert.equal((await chamar(env, "GET", "/m/pizza-da-ana", { agora: T0 + 6 * DIA })).s, 200);
  const pausado = await chamar(env, "GET", "/m/pizza-da-ana", { agora: T0 + 8 * DIA });
  assert.equal(pausado.s, 404);
  assert.ok(pausado.tx.includes("Site pausado") && !pausado.tx.includes("99999"));
  const loja = () => env.DB.prepare("SELECT loja FROM usuarios WHERE id = ?").bind(a.id).first();
  const plano = async (pacote) => env.DB.prepare("UPDATE lojas SET ativo_ate = ?, pacote = ?, plano = 'mensal' WHERE id = ?").bind(T0 + 40 * DIA, pacote, (await loja()).loja).run();
  await plano("vindex");
  assert.equal((await chamar(env, "GET", "/m/pizza-da-ana", { agora: T0 + 8 * DIA })).s, 404);
  await plano("venus");
  assert.equal((await chamar(env, "GET", "/m/pizza-da-ana", { agora: T0 + 8 * DIA })).s, 200);
});

test("projeto pausado fica 90 dias; depois a faxina apaga (e só ele)", async () => {
  const env = ENV(), a = await conta(env), b = await conta(env, "bia@exemplo.com");
  await entrarNaVenus(env, a); await entrarNaVenus(env, b);
  await salvar(env, a); await publicar(env, a);
  await salvar(env, b, projeto({ nome: "Loja da Bia" }));
  const lb = (await env.DB.prepare("SELECT loja FROM usuarios WHERE id = ?").bind(b.id).first()).loja;
  await env.DB.prepare("UPDATE lojas SET ativo_ate = ?, pacote = 'venus' WHERE id = ?").bind(T0 + 300 * DIA, lb).run();
  assert.equal(await apagarProjetosVencidos(env, T0 + 96 * DIA), 0); // 7 de teste + 89 de pausa
  assert.equal(await apagarProjetosVencidos(env, T0 + 98 * DIA), 1);
  const { results } = await env.DB.prepare("SELECT usuario FROM sites_criados").all();
  assert.deepEqual(results.map((r) => r.usuario), [b.id]);
});

test("foto de outra conta não entra no site, nem sai pelo endereço público; apagar a conta leva tudo", async () => {
  const env = ENV(), a = await conta(env), b = await conta(env, "bia@exemplo.com");
  await entrarNaVenus(env, a); await entrarNaVenus(env, b);
  const fotoA = await enviarFoto(env, a), guardada = await enviarFoto(env, a);
  await salvar(env, a, projeto({ capa: "minha", minhaCapa: fotoA }));
  // outra conta tenta usar e ler a foto
  assert.equal((await salvar(env, b, projeto({ nome: "Bia", capa: "minha", minhaCapa: fotoA }))).j.codigo, "foto");
  assert.equal((await chamar(env, "GET", "/criador/projeto", { c: b })).j.projeto, null);
  // antes de publicar não há endereço; publicada, só sai a foto usada no site
  await publicar(env, a);
  assert.equal((await chamar(env, "GET", `/m/pizza-da-ana/f/${fotoA.slice(2)}`)).s, 200);
  assert.equal((await chamar(env, "GET", `/m/pizza-da-ana/f/${guardada.slice(2)}`)).s, 404);
  await salvar(env, b, projeto({ nome: "Loja da Bia" })); await publicar(env, b);
  assert.equal((await chamar(env, "GET", `/m/loja-da-bia/f/${fotoA.slice(2)}`)).s, 404);
  assert.equal((await chamar(env, "GET", `/m/pizza-da-ana/f/${fotoA.slice(2)}`, { agora: T0 + 8 * DIA })).s, 404);
  const eu = await chamar(env, "GET", "/criador/projeto", { c: a });
  assert.ok(eu.j.fotos[fotoA].startsWith("data:image/jpeg;base64,"));
  await apagarConta(env, a.id, T0);
  for (const t of ["sites_criados", "sites_criados_fotos"]) assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE usuario = ?`).bind(a.id).first()).n, 0, t);
});

test("há um teto de fotos por conta", async () => {
  const env = ENV(), a = await conta(env);
  for (let i = 0; i < 40; i++) await enviarFoto(env, a);
  assert.equal((await chamar(env, "POST", "/criador/foto", { c: a, corpo: { dados: JPEG } })).s, 429);
});

test("endereço repetido e nome reservado ganham final diferente", async () => {
  const env = ENV(), a = await conta(env), b = await conta(env, "bia@exemplo.com");
  await entrarNaVenus(env, a); await entrarNaVenus(env, b);
  await salvar(env, a); await publicar(env, a);
  await salvar(env, b); assert.match((await publicar(env, b)).j.link, /\/m\/pizza-da-ana-[a-f0-9]{4}$/);
  const c = await conta(env, "c@exemplo.com"); await entrarNaVenus(env, c);
  await salvar(env, c, projeto({ nome: "Admin" })); assert.match((await publicar(env, c)).j.link, /\/m\/admin-[a-f0-9]{4}$/);
});

test("tela do criador: CSP sem script solto e nada pronto de fora vira HTML", () => {
  const html = readFileSync(new URL("../../site/criar/index.html", import.meta.url), "utf8");
  assert.match(html, /script-src 'self';/);
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), "sem script escrito dentro da página");
  const js = readFileSync(new URL("../../site/criar/estudio.js", import.meta.url), "utf8");
  // a mensagem do login só é aceita da origem do nosso servidor e da janela que abrimos
  assert.ok(js.includes("e.origin!==origem||e.source!==janela"));
  // o token que chega pelo endereço sai dele na hora
  assert.ok(js.includes("history.replaceState"));
});

test("sites antigos: o criador só avisa a própria conta, para ela continuar editando", async () => {
  const env = ENV(), a = await conta(env), b = await conta(env, "bia@exemplo.com");
  await entrarNaVenus(env, a);
  await entrarNaVenus(env, b);
  const ver = async (c) => (await chamar(env, "GET", "/criador/projeto", { c })).j.antigos;
  assert.deepEqual(await ver(a), { meuSite: false, vitrine: false });
  const { loja } = await env.DB.prepare("SELECT loja FROM usuarios WHERE id = ?").bind(a.id).first();
  assert.ok(loja);
  await env.DB.prepare("INSERT INTO site_config (loja, dados, atualizado) VALUES (?, '{}', ?)").bind(loja, T0).run();
  await env.DB.prepare("INSERT INTO sites_vitrine (id, usuario, slug, nome, whats, criado, atualizado) VALUES ('s1', ?, 'antigo-da-ana', 'Ana', '5551999998888', ?, ?)").bind(a.id, T0, T0).run();
  assert.deepEqual(await ver(a), { meuSite: true, vitrine: true });
  assert.deepEqual(await ver(b), { meuSite: false, vitrine: false });
});
