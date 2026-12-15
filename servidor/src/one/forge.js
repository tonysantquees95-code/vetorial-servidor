// Forge do Vetorial One: leitura do GitHub pelo servidor (issues #4 e #5 do vetorial-one).
//
// Segurança:
// - O token do GitHub (GITHUB_TOKEN, só leitura) NUNCA sai do Worker: o
//   navegador fala com /id/forge/* autenticado pelo Vetorial ID e recebe só
//   os campos mínimos mapeados aqui. Nada de repassar o JSON bruto do GitHub.
// - A conta administradora lê com o token do servidor (só os repositórios do
//   dono do token). Qualquer outra conta lê com o GitHub que ela mesma
//   conectou pelo app do GitHub, só leitura, e só os repositórios que escolheu
//   (ver github-usuario.js); sem conexão recebe github_nao_conectado.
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

/**
 * De onde o Forge lê: a conta administradora (GITHUB_TOKEN do servidor, só os
 * repositórios do dono do token) ou o GitHub que a própria pessoa conectou
 * (token do app do GitHub, só leitura, só os repositórios que ela escolheu).
 * O cache é separado por fonte, então uma conta nunca lê o cache da outra.
 */
export function fonteAdministradora(env) {
  return { __fonte: true, token: env.GITHUB_TOKEN, prefixo: "adm", escolhidos: null };
}

export function fonteDoUsuario({ token, usuario, versao, escolhidos }) {
  return {
    __fonte: true, token, prefixo: `u:${usuario}:${versao}`,
    escolhidos: new Set((escolhidos || []).map((x) => String(x).toLowerCase())),
  };
}

const fonteDe = (x) => (x && x.__fonte ? x : fonteAdministradora(x || {}));

function gh(env, caminho, buscar) {
  return comPrazo(`https://api.github.com${caminho}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${fonteDe(env).token}`,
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
async function comCacheForge(env, chave, ttl, atualizar, buscarValor) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const req = new Request(`https://cache.venus/one-forge/${encodeURIComponent(`${fonteDe(env).prefixo}:${chave}`)}`);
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
  return comCacheForge(env, "login", 3600, atualizar, async () => {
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
  return comCacheForge(env, "repos", TTL_REPOS, atualizar, async () => {
    const f = fonteDe(env);
    const lista = await lerGithub(env, f.escolhidos
      ? "/user/repos?sort=pushed&direction=desc&per_page=100"
      : "/user/repos?affiliation=owner&sort=pushed&direction=desc&per_page=100", buscar);
    const repos = (Array.isArray(lista) ? lista : [])
      .filter((r) => !f.escolhidos || f.escolhidos.has(String(r.full_name || "").toLowerCase()));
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

async function conferirDono(env, dono, nome, buscar, atualizar) {
  const f = fonteDe(env);
  if (f.escolhidos) {
    // GitHub da própria pessoa: só os repositórios que ela escolheu no Vetorial One.
    if (!f.escolhidos.has(`${dono}/${nome}`.toLowerCase())) {
      throw new ErroForge(404, "repo_nao_encontrado", "Repositório não encontrado no GitHub.");
    }
    return;
  }
  const login = await loginDoToken(env, buscar, atualizar);
  if (!login || dono.toLowerCase() !== login.toLowerCase()) {
    throw new ErroForge(404, "repo_nao_encontrado", "Repositório não encontrado no GitHub.");
  }
}

export async function branchesForge(env, dono, nome, { atualizar = false, buscar = fetch } = {}) {
  await conferirDono(env, dono, nome, buscar, atualizar);
  return comCacheForge(env, `branches:${dono}/${nome}`, TTL_DETALHE, atualizar, async () => {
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
  await conferirDono(env, dono, nome, buscar, atualizar);
  const alvo = texto(branch, 200);
  return comCacheForge(env, `commits:${dono}/${nome}:${alvo}`, TTL_DETALHE, atualizar, async () => {
    const lista = await lerGithub(
      env,
      `/repos/${encodeURIComponent(dono)}/${encodeURIComponent(nome)}/commits?per_page=20${alvo ? `&sha=${encodeURIComponent(alvo)}` : ""}`,
      buscar,
    );
    return { commits: (Array.isArray(lista) ? lista : []).map(mapearCommit).filter(Boolean) };
  });
}

const primeiraLinha = (m, max = 300) => texto(m, 2000).split("\n")[0].trim().slice(0, max);

export function mapearPr(p) {
  if (!p || !p.number) return null;
  return {
    numero: p.number,
    titulo: texto(p.title, 300),
    autor: texto(p.user?.login, 120),
    rascunho: p.draft === true,
    branch: texto(p.head?.ref, 200),
    base: texto(p.base?.ref, 200),
    criadoEm: texto(p.created_at, 40),
    atualizadoEm: texto(p.updated_at, 40),
    revisoresPedidos: Array.isArray(p.requested_reviewers) ? p.requested_reviewers.length : 0,
    url: texto(p.html_url, 300),
  };
}

export function mapearBuild(r) {
  if (!r || !r.id) return null;
  return {
    id: r.id,
    nome: texto(r.name || r.display_title, 200),
    branch: texto(r.head_branch, 200),
    evento: texto(r.event, 40),
    status: texto(r.status, 40),
    conclusao: r.conclusion ? texto(r.conclusion, 40) : null,
    sha: texto(r.head_sha, 64).slice(0, 7),
    mensagem: primeiraLinha(r.head_commit?.message || r.display_title),
    criadoEm: texto(r.created_at, 40),
    atualizadoEm: texto(r.updated_at, 40),
    url: texto(r.html_url, 300),
  };
}

export function estadoDoBuild(b) {
  if (!b) return "sem_build";
  if (b.status !== "completed") return "rodando";
  if (b.conclusao === "success") return "verde";
  if (b.conclusao === "skipped" || b.conclusao === "neutral") return "neutro";
  if (b.conclusao === "cancelled") return "cancelado";
  return "falhou";
}

export function mapearDeploy(d, status) {
  if (!d || !d.id) return null;
  return {
    id: d.id,
    ambiente: texto(d.environment, 120),
    ref: texto(d.ref, 200),
    sha: texto(d.sha, 64).slice(0, 7),
    criadoEm: texto(d.created_at, 40),
    estado: status ? texto(status.state, 40) : "desconhecido",
    estadoEm: status ? texto(status.created_at, 40) : null,
    // Só o endereço público do ambiente (ex.: GitHub Pages), nunca log interno.
    url: status && /^https:\/\//.test(status.environment_url || "") ? texto(status.environment_url, 300) : null,
  };
}

const base = (dono, nome) => `/repos/${encodeURIComponent(dono)}/${encodeURIComponent(nome)}`;

export async function prsForge(env, dono, nome, { atualizar = false, buscar = fetch } = {}) {
  await conferirDono(env, dono, nome, buscar, atualizar);
  return comCacheForge(env, `prs:${dono}/${nome}`, TTL_DETALHE, atualizar, async () => {
    const lista = await lerGithub(env, `${base(dono, nome)}/pulls?state=open&sort=updated&direction=desc&per_page=30`, buscar);
    return { prs: (Array.isArray(lista) ? lista : []).map(mapearPr).filter(Boolean) };
  });
}

export async function buildsForge(env, dono, nome, branch, { atualizar = false, buscar = fetch } = {}) {
  await conferirDono(env, dono, nome, buscar, atualizar);
  const alvo = texto(branch, 200);
  return comCacheForge(env, `builds:${dono}/${nome}:${alvo}`, TTL_DETALHE, atualizar, async () => {
    const r = await lerGithub(env, `${base(dono, nome)}/actions/runs?per_page=15${alvo ? `&branch=${encodeURIComponent(alvo)}` : ""}`, buscar);
    const builds = (Array.isArray(r?.workflow_runs) ? r.workflow_runs : []).map(mapearBuild).filter(Boolean);
    return { builds: builds.map((b) => ({ ...b, estado: estadoDoBuild(b) })) };
  });
}

export async function deploysForge(env, dono, nome, { atualizar = false, buscar = fetch } = {}) {
  await conferirDono(env, dono, nome, buscar, atualizar);
  return comCacheForge(env, `deploys:${dono}/${nome}`, TTL_DETALHE, atualizar, async () => {
    const lista = await lerGithub(env, `${base(dono, nome)}/deployments?per_page=5`, buscar);
    const deploys = [];
    for (const d of Array.isArray(lista) ? lista : []) {
      let status = null;
      try {
        const s = await lerGithub(env, `${base(dono, nome)}/deployments/${encodeURIComponent(d.id)}/statuses?per_page=1`, buscar);
        status = Array.isArray(s) ? s[0] || null : null;
      } catch (e) {
        if (e instanceof ErroForge && e.codigo === "github_limite") throw e;
      }
      const m = mapearDeploy(d, status);
      if (m) deploys.push(m);
    }
    return { deploys };
  });
}

/**
 * Resumo do que precisa de atenção nos repositórios mais recentes: último
 * build da branch padrão e PRs abertos. É o que a barra Ctrl K usa para
 * responder "quais builds falharam?" e "tem PR aguardando?".
 */
export async function atencaoForge(env, { atualizar = false, buscar = fetch, agora = Date.now(), quantos = 12 } = {}) {
  return comCacheForge(env, "atencao", TTL_REPOS, atualizar, async () => {
    const { repos } = await listarReposForge(env, { atualizar, buscar, agora });
    const alvo = repos.filter((r) => !r.arquivado).slice(0, quantos);
    const itens = [];
    for (let i = 0; i < alvo.length; i += 4) {
      const lote = alvo.slice(i, i + 4);
      itens.push(...await Promise.all(lote.map(async (r) => {
        const caminho = base(r.dono, r.nome);
        let build = null;
        let prsAbertos = 0;
        try {
          const runs = await lerGithub(env, `${caminho}/actions/runs?per_page=1&branch=${encodeURIComponent(r.branchPadrao)}`, buscar);
          const b = mapearBuild(runs?.workflow_runs?.[0]);
          build = b ? { ...b, estado: estadoDoBuild(b) } : null;
        } catch (e) {
          if (e instanceof ErroForge && e.codigo === "github_limite") throw e;
        }
        try {
          const prs = await lerGithub(env, `${caminho}/pulls?state=open&per_page=30`, buscar);
          prsAbertos = Array.isArray(prs) ? prs.length : 0;
        } catch (e) {
          if (e instanceof ErroForge && e.codigo === "github_limite") throw e;
        }
        return { repo: r.completo, nome: r.nome, dono: r.dono, branchPadrao: r.branchPadrao, build, prsAbertos };
      })));
    }
    return { itens, geradoEm: agora };
  });
}

/**
 * Rotas GET /id/forge/* — chamar só com a sessão do Vetorial ID já validada.
 * Devolve null quando o caminho não é do Forge.
 */
export async function tratarForge(env, { caminho, url, metodo, ehAdministrador, fonteUsuario, buscar = fetch }) {
  if (caminho !== "/id/forge/repos" && caminho !== "/id/forge/atencao" && !caminho.startsWith("/id/forge/repos/")) return null;
  if (metodo !== "GET") throw new ErroForge(405, "metodo_nao_permitido", "O Forge é somente leitura.");
  let fonte;
  if (ehAdministrador) {
    if (!env.GITHUB_TOKEN) {
      throw new ErroForge(503, "github_nao_configurado",
        "O servidor ainda não tem o token de leitura do GitHub configurado.");
    }
    fonte = fonteAdministradora(env);
  } else {
    // GitHub que a própria pessoa conectou (só leitura, só os repositórios escolhidos).
    fonte = fonteUsuario ? await fonteUsuario() : null;
    if (!fonte) {
      throw new ErroForge(403, "github_nao_conectado",
        "Esta conta ainda não tem um GitHub conectado ao Vetorial One.");
    }
  }
  env = fonte;
  const atualizar = url.searchParams.get("atualizar") === "1";
  if (caminho === "/id/forge/repos") return listarReposForge(env, { atualizar, buscar });
  if (caminho === "/id/forge/atencao") return atencaoForge(env, { atualizar, buscar });

  const m = /^\/id\/forge\/repos\/([^/]+)\/([^/]+)\/(branches|commits|prs|builds|deploys)$/.exec(caminho);
  if (!m) throw new ErroForge(404, "nao_encontrado", "não encontrado");
  const dono = decodeURIComponent(m[1]);
  const nome = decodeURIComponent(m[2]);
  if (!NOME_VALIDO.test(dono) || !NOME_VALIDO.test(nome)) {
    throw new ErroForge(400, "repo_invalido", "Nome de repositório inválido.");
  }
  if (m[3] === "branches") return branchesForge(env, dono, nome, { atualizar, buscar });
  if (m[3] === "prs") return prsForge(env, dono, nome, { atualizar, buscar });
  if (m[3] === "builds") return buildsForge(env, dono, nome, url.searchParams.get("branch") || "", { atualizar, buscar });
  if (m[3] === "deploys") return deploysForge(env, dono, nome, { atualizar, buscar });
  return commitsForge(env, dono, nome, url.searchParams.get("branch") || "", { atualizar, buscar });
}
