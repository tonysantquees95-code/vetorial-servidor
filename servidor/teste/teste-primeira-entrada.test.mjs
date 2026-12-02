import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { cadastrar, entrar } from "../src/id/conta.js";
import { estadoDaAssinatura, iniciarCobranca } from "../src/loja/assinatura.js";

process.removeAllListeners("warning");
const ENV = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123", MERCADOPAGO_ACCESS_TOKEN: "x" });
const DIA = 86_400_000;
const T = Date.parse("2026-12-01T12:00:00-03:00");
const disp = (n) => ({ id: `aparelho-${n}-xxxxxxxx`, nome: `Aparelho ${n}`, plataforma: "android" });
const dados = { email: "a@b.com", senha: "senha-forte-1", nome: "A", dispositivo: disp(1) };
const lojaDe = (env) => env.DB.prepare("SELECT l.* FROM lojas l JOIN usuarios u ON u.loja = l.id").first();

test("conta criada fora da Valenial AI guarda o teste; os 7 dias começam na primeira entrada e não reiniciam", async () => {
  const env = ENV();
  await cadastrar(env, { ...dados, app: "vyntem" }, T);
  let l = await lojaDe(env);
  assert.equal(l.trial_fim, 0);
  assert.equal(l.teste_pendente, 1);
  assert.equal((await estadoDaAssinatura(env, l, T)).testeAindaNaoComecou, true);
  for (const app of ["vyntem", "vortex", "voxix", "velox"]) await entrar(env, { ...dados, app }, T + DIA);
  assert.equal((await lojaDe(env)).trial_fim, 0);
  const primeira = T + 30 * DIA; // entrou bem depois do prazo de cadastro: continua com os 7 dias inteiros
  await entrar(env, { ...dados, app: "venus" }, primeira);
  l = await lojaDe(env);
  assert.equal(l.trial_fim, primeira + 7 * DIA);
  assert.equal(l.teste_pendente, 0);
  await entrar(env, { ...dados, app: "venus" }, primeira + 3 * DIA);
  assert.equal((await lojaDe(env)).trial_fim, primeira + 7 * DIA);
});

test("cadastro direto na Valenial AI começa na hora; senha errada não gasta o teste", async () => {
  const env = ENV();
  await cadastrar(env, { ...dados, app: "venus" }, T);
  assert.equal((await lojaDe(env)).trial_fim, T + 7 * DIA);
  const outro = ENV();
  await cadastrar(outro, { ...dados, app: "vyntem" }, T);
  await assert.rejects(() => entrar(outro, { ...dados, senha: "errada-123", app: "venus" }, T + DIA));
  assert.equal((await lojaDe(outro)).teste_pendente, 1);
});

test("quem não tem direito (prazo encerrado ou aparelho repetido) não ganha teste na primeira entrada", async () => {
  const env = { ...ENV(), TESTE_GRATIS_ATE: String(T - 1) };
  await cadastrar(env, { ...dados, app: "vyntem" }, T);
  // bloqueio total: sem direito ao teste, o app pago nem abre (a mensagem diz o motivo e leva a assinar)
  await assert.rejects(entrar(env, { ...dados, app: "venus" }, T + DIA), (e) => e.status === 402 && e.codigo === "sem_plano" && /assinar\.html/.test(e.dados.assinar));
  const l = await lojaDe(env);
  assert.equal(l.plano, "sem_teste");
  assert.equal(l.trial_fim, T);
});

test("assinar antes da primeira entrada começa o teste e a 1ª cobrança fica para depois dos 7 dias", async () => {
  const env = ENV();
  await cadastrar(env, { ...dados, app: "vyntem" }, T);
  const antes = globalThis.fetch;
  let corpo;
  globalThis.fetch = async (u, op) => { corpo = JSON.parse(op.body); return new Response(JSON.stringify({ init_point: "https://mp.exemplo/x" }), { status: 201 }); };
  try { await iniciarCobranca(env, await lojaDe(env), "mercadopago", "https://v.test", T, "venus", "a@b.com"); } finally { globalThis.fetch = antes; }
  assert.equal(corpo.auto_recurring.start_date, new Date(T + 7 * DIA).toISOString());
  assert.equal((await lojaDe(env)).trial_fim, T + 7 * DIA);
});

test("entrar pela página do site não gasta o teste; abrir a Valenial AI depois começa os 7 dias", async () => {
  const env = ENV();
  await cadastrar(env, { ...dados, origem: "site" }, T);
  await entrar(env, { ...dados, origem: "site" }, T + DIA);
  assert.equal((await lojaDe(env)).teste_pendente, 1);
  await entrar(env, dados, T + 2 * DIA); // o app instalado não manda origem
  assert.equal((await lojaDe(env)).trial_fim, T + 9 * DIA);
});

test("a página de login manda a origem certa", async () => {
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync(new URL("../src/id/pagina.js", import.meta.url), "utf8"), /origem:paraApp\?"app":"site"/);
});
