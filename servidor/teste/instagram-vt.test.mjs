import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { conectar, importar, agir, resumo, rodarInstagram } from "../src/dev/instagram.js";
import { tratarDev } from "../src/dev/rotas.js";

process.removeAllListeners("warning");
const T0 = 1_800_000_000_000;
const TOKEN = "IG" + "a".repeat(60);
const ENV = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123" });
const ok = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
function meta({ estado = "FINISHED", publicar = () => ok({ id: "999" }) } = {}) {
  const chamadas = [];
  const f = async (url, init) => {
    const u = String(url); chamadas.push({ u, corpo: init?.body ? JSON.parse(init.body) : null });
    if (u.includes("/me?")) return ok({ user_id: "17840000001", username: "vetorial_tech" });
    if (u.endsWith("/media_publish")) return publicar();
    if (u.endsWith("/media")) return ok({ id: "cont1" });
    if (u.includes("status_code")) return ok({ status_code: estado });
    if (u.includes("permalink")) return ok({ permalink: "https://instagram.com/reel/x" });
    if (u.includes("like_count")) return ok({ like_count: 4, comments_count: 2 });
    if (u.includes("/insights")) return ok({ data: [{ name: "reach", values: [{ value: 50 }] }] });
    return ok({ access_token: TOKEN + "b" });
  };
  f.chamadas = chamadas;
  f.publicacoes = () => chamadas.filter((c) => c.u.endsWith("/media_publish")).length;
  return f;
}
async function cenario(f) {
  const env = ENV();
  await conectar(env, { token: TOKEN }, { agora: T0, f });
  await importar(env, { posts: [{ ref: "s1-a", tipo: "reels", midia: "https://exemplo.com/a.mp4", legenda: "oi", quando: T0 }] }, { agora: T0 });
  return env;
}
const um = async (env) => (await resumo(env)).posts[0];

test("o token fica cifrado e nunca volta para a tela", async () => {
  const env = await cenario(meta());
  const l = await env.DB.prepare("SELECT dados FROM vt_instagram_conta").first();
  assert.ok(!l.dados.includes(TOKEN));
  assert.ok(!JSON.stringify(await resumo(env)).includes(TOKEN));
  await assert.rejects(conectar(env, { token: "abc" + "x".repeat(60) }, { f: meta() }), /começa com IG/);
});

test("nada é publicado sem aprovação", async () => {
  const f = meta(); const env = await cenario(f);
  await rodarInstagram(env, { agora: T0 + 1000, f });
  assert.equal((await um(env)).status, "rascunho");
  assert.ok(!f.chamadas.some((c) => c.u.endsWith("/media")));
});

test("Reels aprovado: envia, espera processar, publica uma vez e lê os números", async () => {
  const f = meta(); const env = await cenario(f);
  await agir(env, 1, { acao: "aprovar" }, { agora: T0 });
  await rodarInstagram(env, { agora: T0 + 1000, f });
  assert.equal((await um(env)).status, "processando");
  assert.equal(f.chamadas.find((c) => c.u.endsWith("/media")).corpo.media_type, "REELS");
  await rodarInstagram(env, { agora: T0 + 601_000, f });
  await rodarInstagram(env, { agora: T0 + 1_201_000, f });
  const p = await um(env);
  assert.equal(p.status, "publicado");
  assert.equal(f.publicacoes(), 1);
  assert.deepEqual(p.metricas, { curtidas: 4, comentarios: 2, alcance: 50 });
  await assert.rejects(agir(env, 1, { acao: "aprovar" }), /já está sendo publicado ou já saiu/);
});

test("sem confirmação da Meta o post vai para conferir e não sai de novo sozinho", async () => {
  const f = meta({ publicar: () => ok({}, 500) }); const env = await cenario(f);
  await agir(env, 1, { acao: "aprovar" }, { agora: T0 });
  for (let i = 1; i <= 5; i++) await rodarInstagram(env, { agora: T0 + i * 600_000, f });
  assert.equal((await um(env)).status, "conferir");
  assert.equal(f.publicacoes(), 1);
});

test("editar tira a aprovação; pacote repetido e mídia ruim são recusados", async () => {
  const env = await cenario(meta());
  await agir(env, 1, { acao: "aprovar" }, { agora: T0 });
  assert.equal((await agir(env, 1, { acao: "editar", legenda: "nova" })).status, "rascunho");
  assert.deepEqual(await importar(env, { posts: [{ ref: "s1-a", tipo: "reels", midia: "https://exemplo.com/a.mp4" }] }), { novos: 0, repetidos: 1 });
  await assert.rejects(importar(env, { posts: [{ tipo: "reels", midia: "http://exemplo.com/a.mp4" }] }), /https/);
  await assert.rejects(importar(env, { posts: [] }), /de 1 a 30/);
});

test("ataque: rotas do Instagram sem login de administrador são recusadas", async () => {
  const env = await cenario(meta());
  for (const [m, c] of [["GET", "/dev/instagram"], ["POST", "/dev/instagram/conta"], ["DELETE", "/dev/instagram/conta"], ["POST", "/dev/instagram/posts"], ["POST", "/dev/instagram/posts/1"], ["POST", "/dev/instagram/metricas"]]) {
    const url = new URL("https://s.exemplo" + c);
    const r = await tratarDev(new Request(url, { method: m, headers: { authorization: "Bearer falso" }, ...(m === "POST" ? { body: "{}" } : {}) }), env, url, c);
    assert.ok([401, 403, 503].includes(r.status), `${m} ${c} → ${r.status}`);
  }
  assert.equal((await um(env)).status, "rascunho");
});

test("pelo Facebook: só a página da @vetorial_tech serve, nunca a da loja", async () => {
  const pagina = (nome, id, token) => ({ access_token: token, instagram_business_account: { id, username: nome } });
  const loja = pagina("desejo_loja", "17840000009", "EAA" + "l".repeat(60));
  const nossa = pagina("vetorial_tech", "17840000001", "EAA" + "v".repeat(60));
  const urls = [];
  const f = (paginas) => async (u) => { urls.push(String(u)); return ok({ data: paginas }); };
  const env = ENV();
  await assert.rejects(conectar(env, { token: "EAA" + "u".repeat(60) }, { f: f([loja]) }), /não dá acesso à @vetorial_tech/);
  assert.equal((await resumo(env)).conectado, false);
  assert.equal((await conectar(env, { token: "EAA" + "u".repeat(60) }, { f: f([loja, nossa]) })).usuario, "vetorial_tech");
  assert.ok(urls.every((u) => u.startsWith("https://graph.facebook.com/")));
  await importar(env, { posts: [{ tipo: "foto", midia: "https://exemplo.com/a.jpg", quando: T0 }] }, { agora: T0 });
  await agir(env, 1, { acao: "aprovar" }, { agora: T0 });
  const m = meta();
  await rodarInstagram(env, { agora: T0 + 30 * 86_400_000, f: m });
  assert.ok(m.chamadas.length && m.chamadas.every((c) => c.u.startsWith("https://graph.facebook.com/")));
});
