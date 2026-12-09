import { estadoGeral, buildsDoStatus, buildsDoRepo } from "../src/dev/github.js";
import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { falhasDeBuild, avisosDeRelatos, verificarBuilds, verificarRelatos, listarAlertas, marcarAlerta } from "../src/dev/alertas.js";
import { PROJETOS } from "../src/dev/github.js";

const mk = () => ({ DB: bancoDeTeste() });
const P = PROJETOS.find((p) => p.id === "vortex");
const b = (o) => ({ id: 1, workflow: "App (interface e Windows)", estado: "completed", resultado: "failure", numero: 98, commit: "84e0088", ...o });

test("alertas: só build concluído com falha vira aviso (cancelado e em andamento não)", () => {
  const r = falhasDeBuild(P, [b({}), b({ id: 2, resultado: "cancelled" }), b({ id: 3, estado: "in_progress", resultado: null }), b({ id: 4, resultado: "success" })]);
  assert.equal(r.length, 1);
  assert.match(r[0].titulo, /Build falhou: RoyalHub/);
  assert.match(r[0].detalhe, /#98/);
});

test("alertas: build falho avisa uma vez só e some quando um build verde vem depois", async () => {
  const env = mk();
  assert.equal(await verificarBuilds(env, 1000, async () => [b({})]), PROJETOS.filter((p) => p.repo && !p.arquivado).length);
  assert.equal(await verificarBuilds(env, 2000, async () => [b({})]), 0); // mesmo build: não repete
  let l = await listarAlertas(env);
  assert.equal(l.novos, PROJETOS.filter((p) => p.repo && !p.arquivado).length);
  await verificarBuilds(env, 3000, async () => [b({ id: 9, resultado: "success", numero: 99 })]);
  l = await listarAlertas(env);
  assert.equal(l.alertas.length, 0);
});

test("alertas: cada relato de problema avisa e 3 na mesma hora viram erro em alta", () => {
  const agora = 10 * 3600000;
  const rel = [1, 2, 3].map((i) => ({ id: i, app: "venus", texto: "travou " + i, criado: agora - i * 60000 }));
  const r = avisosDeRelatos(rel, agora);
  assert.equal(r.filter((x) => x.tipo === "relato").length, 3);
  assert.equal(r.filter((x) => x.tipo === "alta").length, 1);
  assert.equal(avisosDeRelatos(rel.slice(0, 2), agora).filter((x) => x.tipo === "alta").length, 0);
});

test("alertas: lê os relatos do banco, marca como visto e resolvido", async () => {
  const env = mk(); const agora = Date.now();
  for (let i = 0; i < 3; i++) await env.DB.prepare("INSERT INTO feedbacks (criado, app, versao, plataforma, tipo, texto) VALUES (?, 'velox', '1.1', 'android', 'problema', ?)").bind(agora - i * 1000, "não abre " + i).run();
  await env.DB.prepare("INSERT INTO feedbacks (criado, app, versao, plataforma, tipo, texto) VALUES (?, 'velox', '1.1', 'android', 'elogio', 'bom')").bind(agora).run();
  assert.equal(await verificarRelatos(env, agora), 4); // 3 relatos + 1 erro em alta; elogio não avisa
  assert.equal(await verificarRelatos(env, agora), 0);
  let l = await listarAlertas(env);
  assert.equal(l.novos, 4);
  await marcarAlerta(env, 0, { todos: true });
  l = await listarAlertas(env);
  assert.equal(l.novos, 0);
  await marcarAlerta(env, l.alertas[0].id, { status: "resolvido" });
  assert.equal((await listarAlertas(env)).alertas.length, 3);
});

test("alertas: projeto arquivado e teste do laboratório não avisam, e avisos antigos deles saem", async () => {
  const env = mk();
  const velho = (app, fluxo) => env.DB.prepare("INSERT INTO dev_alertas (criado, tipo, app, grupo, titulo, detalhe, chave) VALUES (1, 'build', ?, ?, 't', 'd', ?)").bind(app, `${app}|${fluxo}`, `velho:${app}`).run();
  await velho("voxix", "APK");
  await velho("vexperyon", "Laboratório de testes");
  await verificarBuilds(env, 5000, async () => [b({ workflow: "Laboratório de testes" })]);
  const apps = (await listarAlertas(env)).alertas.map((a) => a.app);
  for (const fora of ["voxix", "vspace", "vexperyon"]) assert.ok(!apps.includes(fora), fora);
});

test("projetos: os arquivados seguem na lista e o laboratório não pinta o Vexperyon de vermelho", () => {
  assert.deepEqual(PROJETOS.filter((p) => p.arquivado).map((p) => p.id).sort(), ["voxix", "vspace"]);
  const vx = PROJETOS.find((p) => p.id === "vexperyon");
  assert.equal(estadoGeral(buildsDoStatus(vx, [b({ workflow: "Laboratório de testes" }), b({ id: 2, workflow: "Apps (Android e Windows)", resultado: "success" })])), "ok");
});

test("falha do Dependabot não esconde nem substitui o build da versão principal", async () => {
  const run = (o) => ({ id: 1, name: "Testar", status: "completed", conclusion: "success", run_number: 1, head_sha: "abcdef123", updated_at: "2026-12-04T00:00:00Z", html_url: "u", event: "push", head_branch: "main", actor: { login: "dono" }, ...o });
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ workflow_runs: [
    run({ id: 3, conclusion: "failure", event: "pull_request", head_branch: "dependabot/gradle/x", actor: { login: "dependabot[bot]" } }),
    run({ id: 2, name: "gradle in /", event: "dynamic", actor: { login: "dependabot[bot]" } }),
    run({ id: 1, conclusion: "failure" }),
  ] }));
  try {
    const builds = await buildsDoRepo({ GITHUB_TOKEN: "t" }, "dono/repo");
    assert.deepEqual(builds.map((b) => b.id), [1]);
    assert.equal(estadoGeral(builds), "falhou"); // falha de verdade na principal continua vermelha
  } finally {
    globalThis.fetch = original;
  }
});

test("builds: execução com o YAML quebrado (nome = caminho) é do mesmo fluxo e um build verde depois a resolve", async () => {
  const run = (o) => ({ id: 1, workflow_id: 442439685, name: "Brazzuca (APK)", status: "completed", conclusion: "success", run_number: 1, head_sha: "abcdef123", updated_at: "2026-12-09T00:00:00Z", html_url: "u", event: "push", head_branch: "main", actor: { login: "dono" }, ...o });
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ workflow_runs: [
    run({ id: 3 }),
    run({ id: 2, name: ".github/workflows/app.yml", conclusion: "failure" }),
  ] }));
  try {
    const builds = await buildsDoRepo({ GITHUB_TOKEN: "t" }, "dono/brazzuca-teste");
    assert.equal(builds.length, 1);
    assert.equal(builds[0].workflow, "Brazzuca (APK)");
    assert.equal(estadoGeral(builds), "ok");
  } finally {
    globalThis.fetch = original;
  }
});

test("alertas: aviso de build de fluxo que não falha mais (inclusive o de nome antigo) se resolve sozinho", async () => {
  const env = mk();
  await env.DB.prepare("INSERT INTO dev_alertas (criado, tipo, app, grupo, titulo, detalhe, chave) VALUES (1, 'build', 'brazzuca', 'brazzuca|.github/workflows/app.yml', 't', 'd', 'build:brazzuca:1')").run();
  await verificarBuilds(env, 7000, async () => [b({ id: 3, workflow: "Brazzuca (APK)", resultado: "success" })]);
  assert.equal((await listarAlertas(env)).alertas.filter((a) => a.app === "brazzuca").length, 0);
});
