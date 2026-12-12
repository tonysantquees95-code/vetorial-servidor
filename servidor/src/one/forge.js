// Forge do Vetorial One: leitura do GitHub pelo servidor (issue #4 do vetorial-one).
//
// Segurança:
// - O token do GitHub (GITHUB_TOKEN, só leitura) NUNCA sai do Worker: o
//   navegador fala com /id/forge/* autenticado pelo Vetorial ID e recebe só
//   os campos mínimos mapeados aqui. Nada de repassar o JSON bruto do GitHub.
// - Enquanto não existe OAuth do GitHub por usuário, só a conta
//   administradora (dona do token) lê o Forge; qualquer outra conta recebe
//   github_nao_conectado e a tela mostra "conectar GitHub" sem inventar dados.
// - Só GET na API do GitHub, só repositórios do dono do token (owner precisa
//   ser o login do token), cache curto na borda e rate limit traduzido.
import { comPrazo } from "../prazo.js";

export class ErroForge extends Error {
  constructor(status, codigo, mensagem, dados = {}) {
    super(mensagem);
    this.name = "ErroForge";
    this.status = status;
    this.codigo = codigo;
    this.dados = dados;
  }
}

const NOME_VALIDO = /^[A-Za-z0-9_.-]{1,100}$/;
const DIAS_ATENCAO = 90;
const TTL_REPOS = 300;
const TTL_DETALHE = 120;

function gh(env, caminho, buscar) {
  return comPrazo(`https://api.github.com${caminho}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      "User-Agent": "vetorial-one-forge",
      "X-GitHub-Api-Version": "2022-11-28",
      Accept: "application/vnd.github+json",
    },
  }, 20000, buscar);
}

async function lerGithub(env, caminho, buscar) {
  let r;
  try {
    r = await gh(env, caminho, buscar);
  } catch {
    throw new ErroForge(502, "github_indisponivel", "Não deu para falar com o GitHub agora.");
  }
  if (r.status === 429 || (r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0")) {
    const reset = Number(r.headers.get("x-ratelimit-reset")) || 0;
    const retry = Number(r.headers.get("retry-after")) || 0;
    throw new ErroForge(429, "github_limite",
      "Limite de leitura do GitHub atingido. Espere um pouco e atualize de novo.",
      { liberaEm: reset ? reset * 1000 : retry ? Date.now() + retry * 1000 : null });
  }
  if (r.status === 404) throw new ErroForge(404, "repo_nao_encontrado", "Repositório não encontrado no GitHub.");
  if (!r.ok) throw new ErroForge(502, "github_erro", `O GitHub respondeu ${r.status} ao ler os projetos.`);
  try {
    return await r.json();
  } catch {
    throw new ErroForge(502, "github_erro", "Resposta inesperada do GitHub.");
  }
}

/** Cache curto na borda; `atualizar` ignora a leitura, mas grava o novo valor. */
async function comCacheForge(chave, ttl, atualizar, buscarValor) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const req = new Request(`https://cache.venus/one-forge/${encodeURIComponent(chave)}`);
  if (cache && !atualizar) {
    const g = await cache.match(req);
    if (g) return g.json();
  }
  const v = await buscarValor();
  if (cache && v !== undefined) {
    await cache.put(req, new Response(JSON.stringify(v), { headers: { "cache-control": `max-age=${ttl}` } }));
  }
  return v;
}

const texto = (v, max = 300) => String(v || "").slice(0, max);

export function mapearCommit(c) {
  if (!c || !c.sha) return null;
  const mensagem = texto(c.commit?.message, 500).split("\n")[0].trim();
  return {
    sha: texto(c.sha, 64),
    mensagem,
    autor: texto(c.commit?.author?.name || c.author?.login, 120),
    quando: texto(c.commit?.author?.date || c.commit?.committer?.date, 40),
    url: texto(c.html_url, 300),
  };
}

export function motivoAtencao(repo, agora = Date.now()) {
  if (repo.archived) return "Repositório arquivado no GitHub";
  if (repo.disabled) return "Repositório desativado no GitHub";
  const push = Date.parse(repo.pushed_at || "");
  if (push && agora - push > DIAS_ATENCAO * 86_400_000) {
    return `Sem atividade há ${Math.floor((agora - push) / 86_400_000)} dias`;
  }
  return null;
}

export function mapearRepo(r, ultimoCommit, agora = Date.now()) {
  return {
    id: r.id,
    nome: texto(r.name, 120),
    completo: texto(r.full_name, 200),
    dono: texto(r.owner?.login, 120),
    descricao: texto(r.description, 300),
    privado: r.private === true,
    arquivado: r.archived === true,
    linguagem: texto(r.language, 60),
    branchPadrao: texto(r.default_branch, 120) || "main",
    atualizadoEm: texto(r.updated_at, 40),
    enviadoEm: texto(r.pushed_at, 40),
    url: texto(r.html_url, 300),
    ultimoCommit: ultimoCommit || null,
    atencao: motivoAtencao(r, agora),
  };
}

async function loginDoToken(env, buscar, atualizar) {
  return comCacheForge("login", 3600, atualizar, async () => {
    const eu = await lerGithub(env, "/user", buscar);
    return texto(eu.login, 120);
  });
}

async function ultimoCommitDoRepo(env, repo, buscar) {
  try {
    const lista = await lerGithub(
      env,
      `/repos/${encodeURIComponent(repo.owner.login)}/${encodeURIComponent(repo.name)}/commits?per_page=1&sha=${encodeURIComponent(repo.default_branch || "main")}`,
      buscar,
    );
    return Array.isArray(lista) && lista[0] ? mapearCommit(lista[0]) : null;
  } catch (e) {
    // Limite do GitHub não pode virar "sem commit" silencioso em todos os cards.
    if (e instanceof ErroForge && e.codigo === "github_limite") throw e;
    return null;
  }
}

export async function listarReposForge(env, { atualizar = false, buscar = fetch, agora = Date.now() } = {}) {
  return comCacheForge("repos", TTL_REPOS, atualizar, async () => {
    const lista = await lerGithub(
      env, "/user/repos?affiliation=owner&sort=pushed&direction=desc&per_page=100", buscar);
    const repos = Array.isArray(lista) ? lista : [];
    // Último commit por repo, em lotes pequenos para não estourar o limite secundário.
    const comCommit = [];
    for (let i = 0; i < repos.length; i += 6) {
      const lote = repos.slice(i, i + 6);
      comCommit.push(...await Promise.all(lote.map(async (r) =>
        mapearRepo(r, await ultimoCommitDoRepo(env, r, buscar), agora))));
    }
    return { repos: comCommit, geradoEm: agora };
  });
}

async function conferirDono(env, dono, buscar, atualizar) {
  const login = await loginDoToken(env, buscar, atualizar);
  if (!login || dono.toLowerCase() !== login.toLowerCase()) {
    throw new ErroForge(404, "repo_nao_encontrado", "Repositório não encontrado no GitHub.");
  }
}

export async function branchesForge(env, dono, nome, { atualizar = false, buscar = fetch } = {}) {
  await conferirDono(env, dono, buscar, atualizar);
  return comCacheForge(`branches:${dono}/${nome}`, TTL_DETALHE, atualizar, async () => {
    const repo = await lerGithub(env, `/repos/${encodeURIComponent(dono)}/${encodeURIComponent(nome)}`, buscar);
    const lista = await lerGithub(
      env, `/repos/${encodeURIComponent(dono)}/${encodeURIComponent(nome)}/branches?per_page=100`, buscar);
    return {
      branches: (Array.isArray(lista) ? lista : []).map((b) => ({
        nome: texto(b.name, 200),
        sha: texto(b.commit?.sha, 64),
        protegida: b.protected === true,
        padrao: b.name === repo.default_branch,
      })),
    };
  });
}

export async function commitsForge(env, dono, nome, branch, { atualizar = false, buscar = fetch } = {}) {
  await conferirDono(env, dono, buscar, atualizar);
  const alvo = texto(branch, 200);
  return comCacheForge(`commits:${dono}/${nome}:${alvo}`, TTL_DETALHE, atualizar, async () => {
    const lista = await lerGithub(
      env,
      `/repos/${encodeURIComponent(dono)}/${encodeURIComponent(nome)}/commits?per_page=20${alvo ? `&sha=${encodeURIComponent(alvo)}` : ""}`,
      buscar,
    );
    return { commits: (Array.isArray(lista) ? lista : []).map(mapearCommit).filter(Boolean) };
  });
}

/**
 * Rotas GET /id/forge/* — chamar só com a sessão do Vetorial ID já validada.
 * Devolve null quando o caminho não é do Forge.
 */
export async function tratarForge(env, { caminho, url, metodo, ehAdministrador, buscar = fetch }) {
  if (caminho !== "/id/forge/repos" && !caminho.startsWith("/id/forge/repos/")) return null;
  if (metodo !== "GET") throw new ErroForge(405, "metodo_nao_permitido", "O Forge é somente leitura.");
  if (!ehAdministrador) {
    throw new ErroForge(403, "github_nao_conectado",
      "Esta conta ainda não tem um GitHub conectado ao Vetorial One.");
  }
  if (!env.GITHUB_TOKEN) {
    throw new ErroForge(503, "github_nao_configurado",
      "O servidor ainda não tem o token de leitura do GitHub configurado.");
  }
  const atualizar = url.searchParams.get("atualizar") === "1";
  if (caminho === "/id/forge/repos") return listarReposForge(env, { atualizar, buscar });

  const m = /^\/id\/forge\/repos\/([^/]+)\/([^/]+)\/(branches|commits)$/.exec(caminho);
  if (!m) throw new ErroForge(404, "nao_encontrado", "não encontrado");
  const dono = decodeURIComponent(m[1]);
  const nome = decodeURIComponent(m[2]);
  if (!NOME_VALIDO.test(dono) || !NOME_VALIDO.test(nome)) {
    throw new ErroForge(400, "repo_invalido", "Nome de repositório inválido.");
  }
  if (m[3] === "branches") return branchesForge(env, dono, nome, { atualizar, buscar });
  return commitsForge(env, dono, nome, url.searchParams.get("branch") || "", { atualizar, buscar });
}
