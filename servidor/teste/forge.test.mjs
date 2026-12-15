// Forge do Vetorial One (issue #4): proxy somente leitura do GitHub.
// Fetch do GitHub sempre mockado; nenhum token real, nenhuma escrita.
import test from "node:test";
import assert from "node:assert/strict";
import { tratarForge, mapearRepo, motivoAtencao } from "../src/one/forge.js";

const ENV = { GITHUB_TOKEN: "token-de-teste-somente-leitura" };
const url = (p) => new URL(`https://v.test${p}`);
const jsonResp = (corpo, status = 200, headers = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json", ...headers } });

const repoGithub = (extra = {}) => ({
  id: 10, name: "vetorial-one", full_name: "dono/vetorial-one",
  owner: { login: "dono" }, description: "Ambiente dev", private: true,
  archived: false, disabled: false, language: "TypeScript", default_branch: "main",
  updated_at: "2026-12-12T10:00:00Z", pushed_at: "2026-12-12T10:00:00Z",
  html_url: "https://github.com/dono/vetorial-one",
  // Campos que NÃO podem vazar para o navegador:
  clone_url: "https://github.com/dono/vetorial-one.git", permissions: { admin: true },
  ...extra,
});

const commitGithub = {
  sha: "abc1234def", html_url: "https://github.com/dono/vetorial-one/commit/abc1234def",
  commit: { message: "feat: forge somente leitura\n\ncorpo longo", author: { name: "Toni", date: "2026-12-12T10:00:00Z" } },
  author: { login: "dono" },
};

function buscarMock(rotas) {
  const chamadas = [];
  const buscar = async (u, init = {}) => {
    chamadas.push({ url: String(u), metodo: init.method || "GET", auth: init.headers?.Authorization });
    for (const [trecho, resposta] of rotas) {
      if (String(u).includes(trecho)) return typeof resposta === "function" ? resposta() : resposta;
    }
    return jsonResp({ message: "not found" }, 404);
  };
  return { buscar, chamadas };
}

test("lista repos mapeados com último commit, sem vazar campos brutos nem o token", async () => {
  const { buscar, chamadas } = buscarMock([
    ["/user/repos", () => jsonResp([repoGithub()])],
    ["/commits?per_page=1", () => jsonResp([commitGithub])],
  ]);
  const r = await tratarForge(ENV, {
    caminho: "/id/forge/repos", url: url("/id/forge/repos"), metodo: "GET",
    ehAdministrador: true, buscar,
  });
  assert.equal(r.repos.length, 1);
  assert.equal(r.repos[0].nome, "vetorial-one");
  assert.equal(r.repos[0].privado, true);
  assert.equal(r.repos[0].ultimoCommit.mensagem, "feat: forge somente leitura");
  assert.equal(r.repos[0].ultimoCommit.autor, "Toni");
  const bruto = JSON.stringify(r);
  assert.ok(!bruto.includes("clone_url"));
  assert.ok(!bruto.includes("permissions"));
  assert.ok(!bruto.includes(ENV.GITHUB_TOKEN));
  assert.ok(chamadas.every((c) => c.metodo === "GET"));
  assert.ok(chamadas.every((c) => c.auth === `Bearer ${ENV.GITHUB_TOKEN}`));
});

test("conta não administradora recebe github_nao_conectado, sem chamar o GitHub", async () => {
  const { buscar, chamadas } = buscarMock([]);
  await assert.rejects(
    tratarForge(ENV, {
      caminho: "/id/forge/repos", url: url("/id/forge/repos"), metodo: "GET",
      ehAdministrador: false, buscar,
    }),
    (e) => e.codigo === "github_nao_conectado" && e.status === 403,
  );
  assert.equal(chamadas.length, 0);
});

test("sem token no servidor: github_nao_configurado; método de escrita é recusado", async () => {
  const { buscar } = buscarMock([]);
  await assert.rejects(
    tratarForge({}, {
      caminho: "/id/forge/repos", url: url("/id/forge/repos"), metodo: "GET",
      ehAdministrador: true, buscar,
    }),
    (e) => e.codigo === "github_nao_configurado" && e.status === 503,
  );
  await assert.rejects(
    tratarForge(ENV, {
      caminho: "/id/forge/repos", url: url("/id/forge/repos"), metodo: "POST",
      ehAdministrador: true, buscar,
    }),
    (e) => e.codigo === "metodo_nao_permitido" && e.status === 405,
  );
});

test("rate limit do GitHub vira github_limite com liberaEm", async () => {
  const { buscar } = buscarMock([
    ["/user/repos", () => jsonResp({ message: "API rate limit exceeded" }, 403, {
      "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1800000000",
    })],
  ]);
  await assert.rejects(
    tratarForge(ENV, {
      caminho: "/id/forge/repos", url: url("/id/forge/repos"), metodo: "GET",
      ehAdministrador: true, buscar,
    }),
    (e) => e.codigo === "github_limite" && e.status === 429 && e.dados.liberaEm === 1800000000000,
  );
});

test("branches e commits só de repo do dono do token", async () => {
  const { buscar } = buscarMock([
    ["api.github.com/user", () => jsonResp({ login: "dono" })],
    ["/repos/dono/vetorial-one/branches", () => jsonResp([
      { name: "main", protected: true, commit: { sha: "abc1234" } },
      { name: "feat/forge", protected: false, commit: { sha: "def5678" } },
    ])],
    ["/repos/dono/vetorial-one/commits", () => jsonResp([commitGithub])],
    ["/repos/dono/vetorial-one", () => jsonResp(repoGithub())],
  ]);
  const b = await tratarForge(ENV, {
    caminho: "/id/forge/repos/dono/vetorial-one/branches",
    url: url("/id/forge/repos/dono/vetorial-one/branches"), metodo: "GET",
    ehAdministrador: true, buscar,
  });
  assert.deepEqual(b.branches.map((x) => [x.nome, x.padrao]), [["main", true], ["feat/forge", false]]);

  const c = await tratarForge(ENV, {
    caminho: "/id/forge/repos/dono/vetorial-one/commits",
    url: url("/id/forge/repos/dono/vetorial-one/commits?branch=feat%2Fforge"), metodo: "GET",
    ehAdministrador: true, buscar,
  });
  assert.equal(c.commits[0].sha, "abc1234def");

  await assert.rejects(
    tratarForge(ENV, {
      caminho: "/id/forge/repos/outra-pessoa/segredo/branches",
      url: url("/id/forge/repos/outra-pessoa/segredo/branches"), metodo: "GET",
      ehAdministrador: true, buscar,
    }),
    (e) => e.codigo === "repo_nao_encontrado" && e.status === 404,
  );
});

test("atenção: arquivado ou sem atividade há mais de 90 dias", () => {
  const agora = Date.parse("2026-12-12T12:00:00Z");
  assert.match(motivoAtencao(repoGithub({ archived: true }), agora), /arquivado/);
  assert.match(motivoAtencao(repoGithub({ pushed_at: "2026-08-01T00:00:00Z" }), agora), /Sem atividade há 133 dias/);
  assert.equal(motivoAtencao(repoGithub(), agora), null);
  assert.equal(mapearRepo(repoGithub(), null, agora).atencao, null);
});

test("caminho fora do Forge devolve null (outras rotas do ID seguem)", async () => {
  const { buscar } = buscarMock([]);
  assert.equal(await tratarForge(ENV, {
    caminho: "/id/eu", url: url("/id/eu"), metodo: "GET", ehAdministrador: true, buscar,
  }), null);
});

// ---- Issue #5: PRs, builds, deploys e resumo de atenção (somente leitura) ----
import { mapearPr, mapearBuild, estadoDoBuild, mapearDeploy } from "../src/one/forge.js";

const runGithub = (extra = {}) => ({
  id: 77, name: "CI", head_branch: "main", event: "push", status: "completed", conclusion: "failure",
  head_sha: "abcdef1234567", head_commit: { message: "fix: algo\n\ncorpo" },
  created_at: "2026-12-14T10:00:00Z", updated_at: "2026-12-14T10:05:00Z",
  html_url: "https://github.com/dono/vetorial-one/actions/runs/77",
  // não pode vazar:
  repository: { private: true }, triggering_actor: { login: "x" }, ...extra,
});

test("mapeia PR, build e deploy só com campos mínimos", () => {
  const pr = mapearPr({ number: 3, title: "feat", user: { login: "dono" }, draft: false, head: { ref: "f" }, base: { ref: "main" }, requested_reviewers: [{}], html_url: "https://github.com/x/pull/3", body: "segredo no corpo" });
  assert.equal(pr.numero, 3);
  assert.equal(pr.revisoresPedidos, 1);
  assert.ok(!JSON.stringify(pr).includes("segredo"));
  const b = mapearBuild(runGithub());
  assert.equal(b.sha, "abcdef1");
  assert.equal(b.mensagem, "fix: algo");
  assert.equal(estadoDoBuild(b), "falhou");
  assert.equal(estadoDoBuild({ ...b, status: "in_progress" }), "rodando");
  assert.equal(estadoDoBuild({ ...b, conclusao: "success" }), "verde");
  assert.ok(!JSON.stringify(b).includes("triggering_actor"));
  const d = mapearDeploy({ id: 9, environment: "github-pages", ref: "main", sha: "1234567890" },
    { state: "success", created_at: "2026-12-14T10:00:00Z", environment_url: "https://dono.github.io/x/", log_url: "https://interno" });
  assert.equal(d.estado, "success");
  assert.equal(d.url, "https://dono.github.io/x/");
  assert.ok(!JSON.stringify(d).includes("interno"));
  assert.equal(mapearDeploy({ id: 1 }, { state: "error", environment_url: "javascript:alert(1)" }).url, null);
});

test("rotas de PRs, builds e deploys: só GET, só repo do dono do token", async () => {
  const { buscar, chamadas } = buscarMock([
    ["/user/repos", () => jsonResp([repoGithub()])],
    ["/user", () => jsonResp({ login: "dono" })],
    ["/pulls", () => jsonResp([{ number: 5, title: "PR", user: { login: "dono" }, head: { ref: "f" }, base: { ref: "main" } }])],
    ["/actions/runs", () => jsonResp({ workflow_runs: [runGithub()] })],
    ["/statuses", () => jsonResp([{ state: "success", environment_url: "https://dono.github.io/x/" }])],
    ["/deployments", () => jsonResp([{ id: 9, environment: "github-pages", ref: "main", sha: "1234567" }])],
  ]);
  const chamarForge = (p) => tratarForge(ENV, { caminho: p.split("?")[0], url: url(p), metodo: "GET", ehAdministrador: true, buscar });
  const prs = await chamarForge("/id/forge/repos/dono/r-prs/prs?atualizar=1");
  assert.equal(prs.prs[0].numero, 5);
  const builds = await chamarForge("/id/forge/repos/dono/r-builds/builds?atualizar=1");
  assert.equal(builds.builds[0].estado, "falhou");
  const deploys = await chamarForge("/id/forge/repos/dono/r-deploys/deploys?atualizar=1");
  assert.equal(deploys.deploys[0].estado, "success");
  await assert.rejects(() => chamarForge("/id/forge/repos/outro/r/prs?atualizar=1"), (e) => e.codigo === "repo_nao_encontrado");
  await assert.rejects(() => tratarForge(ENV, { caminho: "/id/forge/repos/dono/r/prs", url: url("/id/forge/repos/dono/r/prs"), metodo: "POST", ehAdministrador: true, buscar }), (e) => e.status === 405);
  assert.ok(chamadas.every((c) => c.metodo === "GET"));
});

test("resumo de atenção: último build e PRs abertos por repositório", async () => {
  const { buscar } = buscarMock([
    ["/commits?per_page=1", () => jsonResp([commitGithub])],
    ["/user/repos", () => jsonResp([repoGithub(), repoGithub({ id: 11, name: "velho", full_name: "dono/velho", archived: true })])],
    ["/pulls", () => jsonResp([{ number: 1 }, { number: 2 }])],
    ["/actions/runs", () => jsonResp({ workflow_runs: [runGithub()] })],
  ]);
  const r = await tratarForge(ENV, { caminho: "/id/forge/atencao", url: url("/id/forge/atencao?atualizar=1"), metodo: "GET", ehAdministrador: true, buscar });
  assert.equal(r.itens.length, 1, "repositório arquivado fica de fora");
  assert.equal(r.itens[0].build.estado, "falhou");
  assert.equal(r.itens[0].prsAbertos, 2);
});
