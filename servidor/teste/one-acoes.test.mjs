// Registro das ações da Mayvis no Vetorial One (issue #6): validação,
// confirmação obrigatória no que é sensível, limite e isolamento por conta.
import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import worker from "../src/index.js";
import { validarRegistro, ErroAcoes, GUARDAR_POR_CONTA, registrarAcao } from "../src/one/acoes.js";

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
async function conta(e, email, n) {
  const r = await chamar(e, "POST", "/id/cadastrar", { corpo: { email, senha: "senha-forte-123", nome: email, dispositivo: disp(n) }, ip: `9.9.${n}.1` });
  assert.ok(r.j?.token, "cadastro de teste falhou");
  return r.j.token;
}
const ok = { acao: "forge.abrir", superficie: "navegacao", risco: "leitura", origem: "one", resultado: "feito", alvo: "forge" };

test("validação: aceita o registro do catálogo e recusa campos fora do contrato", () => {
  assert.equal(validarRegistro(ok).acao, "forge.abrir");
  for (const ruim of [
    { ...ok, acao: "<script>" }, { ...ok, superficie: "terminal" }, { ...ok, risco: "livre" },
    { ...ok, origem: "qualquer-app" }, { ...ok, resultado: "talvez" }, { ...ok, alvo: "texto livre com espaço" },
  ]) assert.throws(() => validarRegistro(ruim), ErroAcoes);
});

test("ação sensível só é registrada como feita com confirmação", () => {
  assert.throws(() => validarRegistro({ ...ok, risco: "sensivel" }), (e) => e.codigo === "sem_confirmacao");
  assert.equal(validarRegistro({ ...ok, risco: "sensivel", confirmado: true }).confirmado, true);
  // Recusa e cancelamento de ação sensível podem ser registrados sem confirmação.
  assert.equal(validarRegistro({ ...ok, risco: "sensivel", resultado: "cancelado" }).resultado, "cancelado");
});

test("rota: grava e lista só as ações da própria conta; sem login é barrado", async () => {
  const e = env();
  const a = await conta(e, "a@x.com", 1);
  const b = await conta(e, "b@x.com", 2);
  assert.equal((await chamar(e, "POST", "/id/one/acoes", { corpo: ok })).s, 401);
  assert.equal((await chamar(e, "POST", "/id/one/acoes", { t: a, corpo: ok })).s, 201);
  assert.equal((await chamar(e, "POST", "/id/one/acoes", { t: a, corpo: { ...ok, resultado: "recusado", acao: "fora-do-catalogo" } })).s, 201);
  const la = await chamar(e, "GET", "/id/one/acoes", { t: a });
  assert.equal(la.s, 200);
  assert.equal(la.j.acoes.length, 2);
  assert.equal(la.j.acoes[0].resultado, "recusado");
  assert.equal(la.j.acoes[0].esteAparelho, true);
  assert.ok(!JSON.stringify(la.j).includes("usuario"), "não devolve o id da conta");
  const lb = await chamar(e, "GET", "/id/one/acoes", { t: b });
  assert.equal(lb.j.acoes.length, 0, "outra conta não lê o registro");
  assert.equal((await chamar(e, "DELETE", "/id/one/acoes", { t: a })).s, 405);
  assert.equal((await chamar(e, "POST", "/id/one/acoes", { t: a, corpo: { ...ok, risco: "sensivel" } })).s, 400);
});

test("guarda só os registros mais recentes de cada conta", async () => {
  const e = env();
  const ctx = { usuario: { id: "u1" }, dispositivo: "d1" };
  for (let i = 0; i < GUARDAR_POR_CONTA + 5; i++) await registrarAcao(e, ctx, ok, 1000 + i);
  const n = e.DB._db.prepare("SELECT COUNT(*) AS n FROM one_acoes WHERE usuario = 'u1'").get().n;
  assert.equal(n, GUARDAR_POR_CONTA);
});
