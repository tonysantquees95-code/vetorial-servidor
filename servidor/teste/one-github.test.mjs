// GitHub de cada pessoa no Forge do Vetorial One (issue #16): conexão pelo app
// do GitHub, token só no servidor (cifrado), só leitura, só os repositórios
// escolhidos, desconectar revoga. Fetch do GitHub sempre mockado.
import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import worker from "../src/index.js";
import { tratarConexaoGithub, retornoDoGithub, fonteGithubDoUsuario } from "../src/one/github-usuario.js";
import { tratarForge } from "../src/one/forge.js";

process.removeAllListeners("warning");
const B = "https://v.test";
const url = (p) => new URL(B + p);
const jsonResp = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
const envApp = () => ({
  DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123",
  GITHUB_APP_CLIENT_ID: "Iv1.teste", GITHUB_APP_CLIENT_SECRET: "segredo-de-teste", GITHUB_APP_SLUG: "vetorial-one",
});

function githubMock({ acesso = "ghu_token_da_pessoa", expira = 28800, recusar = false } = {}) {
  const chamadas = [];
  const buscar = async (u, init = {}) => {
    const s = String(u);
    chamadas.push({ url: s, metodo: init.method || "GET", auth: init.headers?.Authorization, corpo: init.body });
    if (s.includes("/login/oauth/access_token")) {
      if (recusar) return jsonResp({ error: "bad_verification_code" });
      const c = JSON.parse(init.body);
      return jsonResp({ access_token: c.grant_type === "refresh_token" ? "ghu_renovado" : acesso, expires_in: expira, refresh_token: "ghr_renovar", refresh_token_expires_in: 15897600 });
    }
    if (s.endsWith("/user")) return jsonResp({ login: "dev-convidado" });
    if (s.includes("/user/repos")) return jsonResp([
      { full_name: "dev-convidado/app-a", name: "app-a", private: true, owner: { login: "dev-convidado" }, default_branch: "main", html_url: "https://github.com/dev-convidado/app-a" },
      { full_name: "dev-convidado/app-b", name: "app-b", private: false, owner: { login: "dev-convidado" }, default_branch: "main", html_url: "https://github.com/dev-convidado/app-b" },
    ]);
    if (s.includes("/commits")) return jsonResp([]);
    if (s.includes("/branches")) return jsonResp([{ name: "main", commit: { sha: "abc" }, protected: false }]);
    if (s.includes("/repos/dev-convidado/app-a")) return jsonResp({ default_branch: "main" });
    if (s.includes("/applications/")) return new Response(null, { status: 204 });
    return jsonResp({ message: "not found" }, 404);
  };
  return { buscar, chamadas };
}

async function conectar(env, usuario = "u1", mock = githubMock(), agora = 1_000_000) {
  const r = await tratarConexaoGithub(env, { caminho: "/id/forge/conectar", url: url("/id/forge/conectar"), metodo: "POST", usuario, agora });
  const autorizar = new URL(r.url);
  assert.equal(autorizar.origin, "https://github.com");
  assert.equal(autorizar.searchParams.get("client_id"), "Iv1.teste");
  assert.equal(autorizar.searchParams.get("redirect_uri"), `${B}/id/forge/github/retorno`);
  const estado = autorizar.searchParams.get("state");
  const volta = await retornoDoGithub(env, url(`/id/forge/github/retorno?code=codigo&state=${estado}`), { buscar: mock.buscar, agora: agora + 1000 });
  return { volta, estado, mock };
}

test("sem o app do GitHub registrado, a conexão diz isso com clareza", async () => {
  const env = { DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123" };
  const c = await tratarConexaoGithub(env, { caminho: "/id/forge/conexao", url: url("/id/forge/conexao"), metodo: "GET", usuario: "u1" });
  assert.deepEqual(c, { disponivel: false, administrador: false, conectado: false, login: null, escolhidos: [], instalarUrl: null });
  await assert.rejects(
    tratarConexaoGithub(env, { caminho: "/id/forge/conectar", url: url("/id/forge/conectar"), metodo: "POST", usuario: "u1" }),
    (e) => e.codigo === "github_app_nao_configurado");
});

test("conectar: state de uso único, token cifrado no banco e nunca na resposta", async () => {
  const env = envApp();
  const { volta, estado, mock } = await conectar(env);
  assert.equal(volta.status, 302);
  assert.match(volta.headers.get("location"), /vetorial-one\/\?forge=conectado$/);
  const linha = await env.DB.prepare("SELECT * FROM one_github WHERE usuario = 'u1'").first();
  assert.equal(linha.login, "dev-convidado");
  assert.ok(!linha.cofre.includes("ghu_token_da_pessoa"), "token não pode ficar em claro");
  const conexao = await tratarConexaoGithub(env, { caminho: "/id/forge/conexao", url: url("/id/forge/conexao"), metodo: "GET", usuario: "u1" });
  assert.equal(conexao.conectado, true);
  assert.equal(conexao.instalarUrl, "https://github.com/apps/vetorial-one/installations/new");
  assert.ok(!JSON.stringify(conexao).includes("ghu_"));
  // o mesmo state não serve de novo
  const repetido = await retornoDoGithub(env, url(`/id/forge/github/retorno?code=x&state=${estado}`), { buscar: mock.buscar });
  assert.match(repetido.headers.get("location"), /forge=expirou$/);
  // só fala com o GitHub por leitura (fora a troca do código)
  assert.ok(mock.chamadas.every((c) => c.metodo === "GET" || c.url.includes("/login/oauth/access_token")));
});

test("state vencido ou GitHub recusando não conecta", async () => {
  const env = envApp();
  const r = await tratarConexaoGithub(env, { caminho: "/id/forge/conectar", url: url("/id/forge/conectar"), metodo: "POST", usuario: "u1", agora: 0 });
  const estado = new URL(r.url).searchParams.get("state");
  const vencido = await retornoDoGithub(env, url(`/id/forge/github/retorno?code=c&state=${estado}`), { buscar: githubMock().buscar, agora: 11 * 60_000 });
  assert.match(vencido.headers.get("location"), /forge=expirou$/);
  const { volta } = await conectar(env, "u2", githubMock({ recusar: true }));
  assert.match(volta.headers.get("location"), /forge=erro$/);
  assert.equal(await env.DB.prepare("SELECT COUNT(*) n FROM one_github").first().then((x) => x.n), 0);
});

test("Forge da pessoa: só os repositórios escolhidos, com o token dela", async () => {
  const env = envApp();
  const mock = githubMock();
  await conectar(env, "u1", mock);
  const disp = await tratarConexaoGithub(env, { caminho: "/id/forge/disponiveis", url: url("/id/forge/disponiveis"), metodo: "GET", usuario: "u1", buscar: mock.buscar, agora: 1_001_000 });
  assert.deepEqual(disp.repos.map((r) => r.completo), ["dev-convidado/app-a", "dev-convidado/app-b"]);
  const esc = await tratarConexaoGithub(env, {
    caminho: "/id/forge/escolhidos", url: url("/id/forge/escolhidos"), metodo: "PUT", usuario: "u1", buscar: mock.buscar, agora: 1_002_000,
    lerCorpo: async () => ({ repos: ["dev-convidado/app-a", "outra-pessoa/segredo"] }),
  });
  assert.deepEqual(esc.escolhidos, ["dev-convidado/app-a"], "repositório fora do alcance do app é ignorado");

  const fonteUsuario = () => fonteGithubDoUsuario(env, "u1", { buscar: mock.buscar, agora: 1_003_000 });
  const lista = await tratarForge({}, { caminho: "/id/forge/repos", url: url("/id/forge/repos"), metodo: "GET", ehAdministrador: false, fonteUsuario, buscar: mock.buscar });
  assert.deepEqual(lista.repos.map((r) => r.completo), ["dev-convidado/app-a"]);
  const branches = await tratarForge({}, { caminho: "/id/forge/repos/dev-convidado/app-a/branches", url: url("/x"), metodo: "GET", ehAdministrador: false, fonteUsuario, buscar: mock.buscar });
  assert.ok(Array.isArray(branches.branches));
  await assert.rejects(
    tratarForge({}, { caminho: "/id/forge/repos/dev-convidado/app-b/branches", url: url("/x"), metodo: "GET", ehAdministrador: false, fonteUsuario, buscar: mock.buscar }),
    (e) => e.codigo === "repo_nao_encontrado");
  const deLeitura = mock.chamadas.filter((c) => c.url.startsWith("https://api.github.com/"));
  assert.ok(deLeitura.every((c) => c.metodo === "GET" && c.auth === "Bearer ghu_token_da_pessoa"));
  await assert.rejects(
    tratarForge({}, { caminho: "/id/forge/repos", url: url("/id/forge/repos"), metodo: "GET", ehAdministrador: false, fonteUsuario: () => fonteGithubDoUsuario(env, "u-sem-github") }),
    (e) => e.codigo === "github_nao_conectado");
});

test("token vencido é renovado; desconectar revoga e apaga", async () => {
  const env = envApp();
  const mock = githubMock({ expira: 60 });
  await conectar(env, "u1", mock, 1_000_000);
  const fonte = await fonteGithubDoUsuario(env, "u1", { buscar: mock.buscar, agora: 1_000_000 + 120_000 });
  assert.equal(fonte.token, "ghu_renovado");
  const r = await tratarConexaoGithub(env, { caminho: "/id/forge/conexao", url: url("/id/forge/conexao"), metodo: "DELETE", usuario: "u1", buscar: mock.buscar });
  assert.deepEqual(r, { conectado: false });
  const revogar = mock.chamadas.find((c) => c.url.includes("/applications/Iv1.teste/grant"));
  assert.equal(revogar.metodo, "DELETE");
  assert.equal(await fonteGithubDoUsuario(env, "u1", { buscar: mock.buscar }), null);
});

test("pelo worker: a volta do GitHub não exige sessão e as rotas da conexão exigem", async () => {
  const env = envApp();
  const volta = await worker.fetch(new Request(`${B}/id/forge/github/retorno?state=zz&code=c`), env, { waitUntil: () => {} });
  assert.equal(volta.status, 302);
  assert.match(volta.headers.get("location"), /forge=erro$/);
  const semSessao = await worker.fetch(new Request(`${B}/id/forge/conexao`), env, { waitUntil: () => {} });
  assert.equal(semSessao.status, 401);
});
