import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { cadastrar } from "../src/id/conta.js";
import { apagarConta } from "../src/id/apagar.js";
import { tratarEntrada, limparEntrada, limparNome, PARTE, MAX_ARQUIVO, VALIDADE_MS } from "../src/entrada/entrada.js";

process.removeAllListeners("warning");
const T0 = Date.now();
async function mundo() {
  const env = { DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123", ADMIN_EMAIL: "dono@exemplo.com" };
  const conta = (email, n) => cadastrar(env, { email, senha: "senha-forte-1", nome: "N", dispositivo: { id: `aparelho-${n}-xxxxxxxx`, nome: "A", plataforma: "android" } }, T0);
  return { env, dono: await conta("dono@exemplo.com", 1), outro: await conta("outro@exemplo.com", 2) };
}
const chamar = (env, token, metodo, caminho, corpo) => {
  const q = new Request("https://v.test" + caminho, { method: metodo, headers: token ? { authorization: `Bearer ${token}` } : {}, body: corpo });
  return tratarEntrada(q, env, new URL(q.url), new URL(q.url).pathname, T0 + 1000);
};
const abrir = (env, t, bytes, nome = "a.bin", tipo = "arquivo") => chamar(env, t, "POST", "/entrada/itens", JSON.stringify({ nome, tipo, bytes }));
const linhas = (env, t) => env.DB._db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;

test("envia em partes, aparece só depois de concluir, baixa igual e apaga", async () => {
  const { env, dono } = await mundo();
  const dados = Uint8Array.from({ length: PARTE + 300000 }, (_, i) => (i * 7) % 251);
  const { id } = await (await abrir(env, dono.token, dados.length, "foto.jpg")).json();
  const por = (n, d) => chamar(env, dono.token, "PUT", `/entrada/itens/${id}/parte/${n}`, d);
  assert.equal((await por(1, dados.slice(0, PARTE))).status, 200);
  assert.equal((await chamar(env, dono.token, "POST", `/entrada/itens/${id}/concluir`)).status, 409);
  assert.equal((await (await chamar(env, dono.token, "GET", "/entrada")).json()).itens.length, 0);
  assert.equal((await por(2, dados.slice(PARTE, PARTE + 10))).status, 400);
  assert.equal((await por(3, dados.slice(0, 1))).status, 400);
  assert.equal((await por(2, dados.slice(PARTE))).status, 200);
  assert.equal((await chamar(env, dono.token, "POST", `/entrada/itens/${id}/concluir`)).status, 200);
  assert.equal((await por(2, dados.slice(PARTE))).status, 409);
  const l = await (await chamar(env, dono.token, "GET", "/entrada")).json();
  assert.deepEqual([l.itens[0].nome, l.itens[0].bytes], ["foto.jpg", dados.length]);
  const volta = [];
  for (const n of [1, 2]) volta.push(Buffer.from(await (await chamar(env, dono.token, "GET", `/entrada/itens/${id}/parte/${n}`)).arrayBuffer()));
  assert.ok(Buffer.concat(volta).equals(Buffer.from(dados)));
  await chamar(env, dono.token, "DELETE", `/entrada/itens/${id}`);
  assert.equal(linhas(env, "entrada_itens") + linhas(env, "entrada_pedacos"), 0);
});

test("só o dono: sem login e outra conta não enviam, não listam, não baixam e não apagam", async () => {
  const { env, dono, outro } = await mundo();
  const { id } = await (await abrir(env, dono.token, 3)).json();
  for (const t of [undefined, outro.token]) {
    for (const [m, p] of [["GET", "/entrada"], ["GET", `/entrada/itens/${id}/parte/1`], ["PUT", `/entrada/itens/${id}/parte/1`], ["DELETE", `/entrada/itens/${id}`]]) {
      assert.ok([401, 403].includes((await chamar(env, t, m, p, m === "PUT" ? "abc" : undefined)).status), `${m} ${p}`);
    }
    assert.ok([401, 403].includes((await abrir(env, t, 3)).status));
  }
  assert.equal(linhas(env, "entrada_itens"), 1);
});

test("limites: 25 MB por arquivo e 100 MB na fila", async () => {
  const { env, dono } = await mundo();
  assert.equal((await abrir(env, dono.token, MAX_ARQUIVO + 1)).status, 413);
  assert.equal((await abrir(env, dono.token, 0)).status, 400);
  assert.equal((await abrir(env, dono.token, 3, "..")).status, 400);
  assert.equal((await abrir(env, dono.token, 3, "a", "programa")).status, 400);
  for (let i = 0; i < 4; i++) assert.equal((await abrir(env, dono.token, MAX_ARQUIVO)).status, 201);
  const cheia = await abrir(env, dono.token, 1);
  assert.deepEqual([cheia.status, (await cheia.json()).codigo], [413, "caixa_cheia"]);
});

test("vence em 7 dias e some com a conta apagada", async () => {
  const { env, dono } = await mundo();
  const { id } = await (await abrir(env, dono.token, 3)).json();
  await chamar(env, dono.token, "PUT", `/entrada/itens/${id}/parte/1`, "abc");
  await chamar(env, dono.token, "POST", `/entrada/itens/${id}/concluir`);
  await limparEntrada(env, T0 + VALIDADE_MS - 1000);
  assert.equal(linhas(env, "entrada_itens"), 1);
  await limparEntrada(env, T0 + VALIDADE_MS + 5000);
  assert.equal(linhas(env, "entrada_itens") + linhas(env, "entrada_pedacos"), 0);
  const b = await (await abrir(env, dono.token, 3)).json();
  await chamar(env, dono.token, "PUT", `/entrada/itens/${b.id}/parte/1`, "abc");
  await apagarConta(env, env.DB._db.prepare("SELECT id FROM usuarios WHERE email = ?").get("dono@exemplo.com").id);
  assert.equal(linhas(env, "entrada_itens") + linhas(env, "entrada_pedacos"), 0);
});

test("nome sem caminho e sem truque de extensão", () => {
  assert.equal(limparNome("../../.bashrc"), "bashrc");
  assert.equal(limparNome("C:\\x\\nota.txt"), "nota.txt");
  assert.equal(limparNome("foto\u202egpj.sh"), "fotogpj.sh");
  assert.equal(limparNome("a".repeat(200) + ".pdf").length, 100);
  assert.ok(limparNome("a".repeat(200) + ".pdf").endsWith(".pdf"));
});
