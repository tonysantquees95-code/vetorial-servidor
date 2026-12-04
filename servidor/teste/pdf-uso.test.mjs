import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { cadastrar } from "../src/id/conta.js";
import { tratarPdf, registrarUso, situacao, diaDeBrasilia } from "../src/pdf/uso.js";

process.removeAllListeners("warning");
const ENV = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123", ORIGENS_PERMITIDAS: "https://app.exemplo" });
const T0 = Date.now();
async function usuario(env, email = "ana@exemplo.com") {
  const r = await cadastrar(env, { email, senha: "senha-forte-1", nome: "Ana", dispositivo: { id: `aparelho-${email}-xxxxxxxx`, nome: "Navegador", plataforma: "web" } }, T0);
  return { id: r.usuario.id, token: r.token, usuario: await env.DB.prepare("SELECT * FROM usuarios WHERE id = ?").bind(r.usuario.id).first() };
}
const chamar = (env, token, metodo) => tratarPdf(new Request("https://v.test/pdf/uso", { method: metodo, headers: { authorization: `Bearer ${token}` } }), env, new URL("https://v.test/pdf/uso"), "/pdf/uso");

test("sem login não conta nada", async () => {
  const env = ENV();
  assert.equal((await chamar(env, "vazio", "POST")).status, 401);
});

test("conta grátis baixa sem limite e a contagem sobe", async () => {
  const env = ENV();
  const u = await usuario(env);
  for (let i = 1; i <= 25; i++) {
    const r = await chamar(env, u.token, "POST");
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.ok, true); assert.equal(d.ilimitado, true); assert.equal(d.usados, i); assert.equal(d.restantes, null);
  }
});

test("a contagem é por dia (Brasília) e por conta", async () => {
  const env = ENV();
  const a = await usuario(env, "a@exemplo.com"); const b = await usuario(env, "b@exemplo.com");
  await registrarUso(env, a.usuario, T0); await registrarUso(env, a.usuario, T0);
  assert.equal((await situacao(env, b.usuario, T0)).usados, 0);
  const amanha = T0 + 24 * 3_600_000;
  assert.notEqual(diaDeBrasilia(T0), diaDeBrasilia(amanha));
  assert.equal((await registrarUso(env, a.usuario, amanha)).usados, 1);
});
