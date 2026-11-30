import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { criarChave, apagarChave, chaveValida, resumoDoWidget, VALIDADE_DA_CHAVE_MS, MAX_CHAVES } from "../src/dev/widget.js";

process.removeAllListeners("warning");
const mk = (x = {}) => ({ DB: bancoDeTeste(), GITHUB_TOKEN: "teste", ...x });
const b = (o) => ({ id: 1, workflow: "app.yml", estado: "completed", resultado: "success", numero: 5, quando: 10, url: "https://github.com/x", manual: false, ...o });

test("widget: a chave vale 30 dias, some ao sair e não fica guardada em texto", async () => {
  const env = mk();
  const { chave } = await criarChave(env, 1000);
  assert.equal(await chaveValida(env, chave, 2000), true);
  assert.equal(await chaveValida(env, chave, 1001 + VALIDADE_DA_CHAVE_MS), false);
  const { results } = await env.DB.prepare("SELECT chave, valor FROM dev_config").all();
  assert.ok(!JSON.stringify(results).includes(chave));
  await apagarChave(env, chave);
  assert.equal(await chaveValida(env, chave, 2000), false);
});

test("widget: guarda só as chaves mais novas e perde a validade se o administrador mudar", async () => {
  const env = mk();
  const todas = [];
  for (let i = 0; i < MAX_CHAVES + 2; i++) todas.push((await criarChave(env, 1000 + i)).chave);
  assert.equal(await chaveValida(env, todas[0], 5000), false);
  assert.equal(await chaveValida(env, todas.at(-1), 5000), true);
  assert.equal(await chaveValida({ ...env, ADMIN_EMAIL: "outro@exemplo.com" }, todas.at(-1), 5000), false);
});

test("widget: junta falhas e builds rodando, e conta o que não deu para ler", async () => {
  const por = { a: [b({ resultado: "failure" })], b: [b({ estado: "in_progress", resultado: null })], c: [b({ resultado: "failure", manual: true })], d: undefined };
  let n = 0;
  const nomes = Object.keys(por);
  const r = await resumoDoWidget(mk(), async () => nomes[n] ? nomes[n++] : "", 99, async (_e, repo) => por[repo]);
  assert.equal(r.falhas.length, 1);
  assert.equal(r.rodando.length, 1);
  assert.equal(r.lidos, 3);
  assert.equal(r.semLeitura, 1);
  const sem = await resumoDoWidget(mk({ GITHUB_TOKEN: "" }), async () => "x", 99, async () => [b({})]);
  assert.equal(sem.lidos, 0);
  assert.ok(sem.semLeitura > 0);
});
