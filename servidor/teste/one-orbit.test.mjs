// Orbit do Vetorial One: só a própria conta vê, envia, recebe e remove aparelhos.
import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import worker from "../src/index.js";
import { linkSeguro, MAX_NA_FILA } from "../src/one/orbit.js";

process.removeAllListeners("warning");
const B = "https://v.test";
const execCtx = { waitUntil: (p) => p?.catch?.(() => {}) };
const disp = (n) => ({ id: `aparelho-${n}-xxxxxxxx`, nome: `A${n}`, plataforma: "web" });
const env = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123", ORIGENS_PERMITIDAS: "https://app.exemplo" });

async function chamar(e, metodo, caminho, { t, corpo, ip = "1.1.1.1" } = {}) {
  const r = await worker.fetch(new Request(B + caminho, {
    method: metodo,
    headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  }), e, execCtx);
  const tx = await r.text();
  let j = null; try { j = JSON.parse(tx); } catch { /* */ }
  return { s: r.status, j };
}
// a conta nasce pelo cadastro padrão; o One e o Marvin entram nela pelo /id/entrar
async function entrar(e, email, n, { nova = true, app = "one" } = {}) {
  if (nova) {
    const c = await chamar(e, "POST", "/id/cadastrar", { corpo: { email, senha: "senha-forte-123", nome: email, dispositivo: disp(n + 20) }, ip: `8.8.${n}.1` });
    assert.ok(c.j?.token, "cadastro de teste falhou: " + JSON.stringify(c.j));
  }
  const rota = "/id/entrar";
  const r = await chamar(e, "POST", rota, { corpo: { email, senha: "senha-forte-123", nome: email, app, dispositivo: disp(n) }, ip: `9.9.${n}.1` });
  assert.ok(r.j?.token, "entrada de teste falhou: " + JSON.stringify(r.j));
  return r.j.token;
}
const presenca = (e, t, tipo = "celular", nome = "Meu aparelho") => chamar(e, "POST", "/id/one/orbit", { t, corpo: { tipo, nome } });

async function dois(e) {
  const cel = await entrar(e, "a@x.com", 1);
  const pc = await entrar(e, "a@x.com", 2, { nova: false, app: "marvin" });
  await presenca(e, pc, "pc", "PC do Toni");
  const c = await presenca(e, cel);
  const idPc = c.j.aparelhos.find((x) => !x.este).id;
  return { cel, pc, idPc, idCel: c.j.aparelhos.find((x) => x.este).id };
}

test("só https sem usuário e senha é link", () => {
  assert.equal(linkSeguro("https://github.com/a/b"), "https://github.com/a/b");
  for (const ruim of ["http://x.com", "javascript:alert(1)", "file:///etc/passwd", "https://u:s@x.com", "https://localhost", "intent://x", ""]) {
    assert.equal(linkSeguro(ruim), null, ruim);
  }
});

test("celular manda link, PC recebe uma vez e apaga", async () => {
  const e = env();
  const { cel, pc, idPc } = await dois(e);
  const env1 = await chamar(e, "POST", "/id/one/orbit/envios", { t: cel, corpo: { para: idPc, tipo: "link", conteudo: "https://github.com/x/y" } });
  assert.equal(env1.s, 200);
  const r = await presenca(e, pc, "pc", "PC do Toni");
  assert.equal(r.j.envios.length, 1);
  assert.equal(r.j.envios[0].conteudo, "https://github.com/x/y");
  assert.equal(r.j.envios[0].de, "Meu aparelho");
  assert.equal((await chamar(e, "DELETE", `/id/one/orbit/envios/${env1.j.id}`, { t: cel })).j.ok, false, "quem enviou não apaga");
  assert.equal((await chamar(e, "DELETE", `/id/one/orbit/envios/${env1.j.id}`, { t: pc })).j.ok, true);
  assert.equal((await presenca(e, pc, "pc")).j.envios.length, 0);
});

test("outra conta não vê, não envia, não recebe nem remove", async () => {
  const e = env();
  const { cel, idPc } = await dois(e);
  const outro = await entrar(e, "b@x.com", 3);
  const p = await presenca(e, outro);
  assert.equal(p.j.aparelhos.length, 1);
  assert.equal((await chamar(e, "POST", "/id/one/orbit/envios", { t: outro, corpo: { para: idPc, tipo: "texto", conteudo: "oi" } })).s, 404);
  const meu = await chamar(e, "POST", "/id/one/orbit/envios", { t: cel, corpo: { para: idPc, tipo: "texto", conteudo: "segredo" } });
  assert.equal((await chamar(e, "DELETE", `/id/one/orbit/envios/${meu.j.id}`, { t: outro })).j.ok, false);
  assert.equal((await chamar(e, "DELETE", `/id/one/orbit/aparelhos/${idPc}`, { t: outro })).j.ok, false);
  assert.equal((await presenca(e, cel)).j.aparelhos.length, 2);
});

test("remover aparelho encerra a sessão dele", async () => {
  const e = env();
  const { cel, pc, idPc, idCel } = await dois(e);
  assert.equal((await chamar(e, "DELETE", `/id/one/orbit/aparelhos/${idCel}`, { t: cel })).s, 400);
  assert.equal((await chamar(e, "DELETE", `/id/one/orbit/aparelhos/${idPc}`, { t: cel })).j.ok, true);
  assert.equal((await presenca(e, pc, "pc")).s, 401);
  assert.equal((await presenca(e, cel)).j.aparelhos.length, 1);
});

test("sem login, de outro app, entrada ruim e fila cheia são recusados", async () => {
  const e = env();
  const { cel, idPc } = await dois(e);
  assert.equal((await chamar(e, "POST", "/id/one/orbit", { corpo: { tipo: "pc" } })).s, 401);
  const venus = await entrar(e, "c@x.com", 4, { app: "venus" });
  assert.equal((await presenca(e, venus)).s, 403);
  assert.equal((await presenca(e, cel, "servidor")).s, 400);
  const manda = (conteudo, tipo = "texto") => chamar(e, "POST", "/id/one/orbit/envios", { t: cel, corpo: { para: idPc, tipo, conteudo } });
  assert.equal((await manda("http://inseguro.com", "link")).s, 400);
  for (let i = 0; i < MAX_NA_FILA; i++) assert.equal((await manda(`n${i}`)).s, 200);
  assert.equal((await manda("demais")).s, 429);
});
