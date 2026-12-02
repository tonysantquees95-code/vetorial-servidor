import test from "node:test";
import assert from "node:assert/strict";
import { cadastrar, entrar } from "../src/id/conta.js";
import { confirmarPagamento, retornoValido } from "../src/loja/assinatura.js";
import { bancoDeTeste } from "./d1.mjs";

const DIA = 86_400_000;
const D = (n) => ({ id: `aparelho-${n}-xxxxxxxx`, nome: "A", plataforma: "android" });
const base = { email: "b@b.com", senha: "senha-forte-123", telefone: "51911112222", dispositivo: D(1) };
const mundo = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123" });

test("teste acabou: o app pago não abre, diz o motivo e aponta a página de assinar; o site deixa entrar para pagar", async () => {
  const env = mundo(), T = Date.now();
  await cadastrar(env, base, T - 9 * DIA);
  await assert.rejects(entrar(env, base, T), (e) => e.status === 402 && e.codigo === "teste_acabou" && /grátis acabou/.test(e.message) && /assinar\.html\?motivo=teste_acabou/.test(e.dados.assinar));
  assert.equal(env.DB._db.prepare("SELECT COUNT(*) AS n FROM sessoes").get().n, 1); // só a do cadastro; a tentativa bloqueada não abriu sessão nova
  assert.ok((await entrar(env, { ...base, origem: "site" }, T)).token);
});

test("assinatura vencida: o motivo traz a data; pagar volta a abrir o app", async () => {
  const env = mundo(), T = Date.now();
  await cadastrar(env, base, T - 40 * DIA);
  env.DB._db.prepare("UPDATE lojas SET trial_fim = ?, ativo_ate = ?, plano = 'fundadores'").run(T - 33 * DIA, T - 3 * DIA);
  await assert.rejects(entrar(env, base, T), (e) => e.codigo === "assinatura_vencida" && /venceu em/.test(e.message));
  const loja = env.DB._db.prepare("SELECT id FROM lojas").get();
  env.DB._db.prepare("INSERT INTO pagamentos (id, loja, gateway, valor_centavos, status, criado, atualizado, pacote) VALUES ('avu_x', ?, 'mercadopago', 4990, 'aguardando', 1, 1, 'venus')").run(loja.id);
  assert.equal(await confirmarPagamento(env, "avu_x", 4990, "r1", T), true);
  assert.ok((await entrar(env, base, T)).token); // pagou: entra de novo
});

test("apps grátis (Valtym, Vexy Search) continuam abrindo sem plano", async () => {
  const env = mundo(), T = Date.now();
  await cadastrar(env, { ...base, app: "vyntem" }, T - 9 * DIA);
  assert.ok((await entrar(env, { ...base, app: "vyntem" }, T)).token);
  assert.ok((await entrar(env, { ...base, app: "velox" }, T)).token);
});

test("o endereço de volta do pagamento só aceita páginas da Vetorial Tech", () => {
  assert.equal(retornoValido("https://vetorial.tech/assinar.html?pago=1"), "https://vetorial.tech/assinar.html?pago=1");
  assert.equal(retornoValido("https://www.vetorial.tech/x"), "https://www.vetorial.tech/x");
  assert.ok(retornoValido("https://w.exemplo.workers.dev/assinar.html?pago=1", "https://w.exemplo.workers.dev"));
  assert.equal(retornoValido("https://outro.workers.dev/x", "https://w.exemplo.workers.dev"), "");
  for (const ruim of ["http://vetorial.tech/x", "https://vetorial.tech.evil.com/x", "https://evil.com/?vetorial.tech", "javascript:alert(1)", ""]) assert.equal(retornoValido(ruim), "");
});
