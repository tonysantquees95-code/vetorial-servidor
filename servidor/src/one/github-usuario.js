// GitHub de cada pessoa no Forge do Vetorial One (issue #16 do vetorial-one).
//
// Segurança:
// - Conexão pelo app do GitHub da Vetorial Tech (GitHub App), com permissões
//   só de leitura. Ninguém cola token no navegador.
// - O token do GitHub da pessoa fica só aqui, cifrado no D1 com o cofre do
//   servidor (CHAVE_COFRE). Nunca vai em resposta, log ou registro.
// - O Forge só lê os repositórios que a pessoa escolheu.
// - Desconectar apaga o token aqui e revoga a autorização no GitHub.
// - O "state" do OAuth é de uso único, ligado à conta e vale 10 minutos.
//
// Segredos (Cloudflare, nunca no código): GITHUB_APP_CLIENT_ID,
// GITHUB_APP_CLIENT_SECRET e, opcional, GITHUB_APP_SLUG (link de instalar).
import { comPrazo } from "../prazo.js";
import { aleatorio, cifrar, decifrar } from "../loja/cripto.js";
import { ErroForge, fonteDoUsuario } from "./forge.js";

const VALIDADE_ESTADO_MS = 10 * 60_000;
const MAX_ESCOLHIDOS = 100;
const NOME_COMPLETO = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
export const ONE_URL_PADRAO = "https://tonysantquees95-code.github.io/vetorial-one/";

export function githubAppConfigurado(env) {
  return Boolean(env.GITHUB_APP_CLIENT_ID && env.GITHUB_APP_CLIENT_SECRET && env.CHAVE_COFRE);
}

function exigirApp(env) {
  if (!githubAppConfigurado(env)) {
    throw new ErroForge(503, "github_app_nao_configurado",
      "A conexão do GitHub ainda não foi ligada no servidor. Falta registrar o app do GitHub da Vetorial Tech.");
  }
}

const urlDeRetorno = (origem) => `${origem}/id/forge/github/retorno`;
const urlDoOne = (env) => {
  const u = String(env.ONE_URL || ONE_URL_PADRAO);
  return u.startsWith("https://") ? u : ONE_URL_PADRAO;
};

async function postarGithub(buscar, url, corpo) {
  let r;
  try {
    r = await comPrazo(url, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "vetorial-one-forge" },
      body: JSON.stringify(corpo),
    }, 20000, buscar);
  } catch {
    throw new ErroForge(502, "github_indisponivel", "Não deu para falar com o GitHub agora.");
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error || !d.access_token) {
    throw new ErroForge(400, "github_recusou", "O GitHub não aceitou a conexão. Tente conectar de novo.");
  }
  return d;
}

async function lerComToken(buscar, token, caminho) {
  let r;
  try {
    r = await comPrazo(`https://api.github.com${caminho}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`, "User-Agent": "vetorial-one-forge",
        "X-GitHub-Api-Version": "2022-11-28", Accept: "application/vnd.github+json",
      },
    }, 20000, buscar);
  } catch {
    throw new ErroForge(502, "github_indisponivel", "Não deu para falar com o GitHub agora.");
  }
  if (r.status === 401) throw new ErroForge(403, "github_nao_conectado", "A conexão com o GitHub expirou. Conecte de novo.");
  if (!r.ok) throw new ErroForge(502, "github_erro", `O GitHub respondeu ${r.status}.`);
  return r.json();
}

const segredoDosTokens = (d, agora) => ({
  acesso: d.access_token,
  expira: d.expires_in ? agora + Number(d.expires_in) * 1000 : null,
  renovar: d.refresh_token || null,
  renovarExpira: d.refresh_token_expires_in ? agora + Number(d.refresh_token_expires_in) * 1000 : null,
});

async function lerLinha(env, usuario) {
  return env.DB.prepare("SELECT usuario, login, cofre, escolhidos, atualizado FROM one_github WHERE usuario = ?")
    .bind(usuario).first();
}

async function apagarLinha(env, usuario) {
  await env.DB.prepare("DELETE FROM one_github WHERE usuario = ?").bind(usuario).run();
}

/** Token válido da pessoa, renovando quando perto de vencer; null se não há conexão útil. */
async function tokenValido(env, linha, { buscar, agora }) {
  let segredo;
  try {
    segredo = await decifrar(env, linha.cofre);
  } catch {
    await apagarLinha(env, linha.usuario);
    return null;
  }
  if (!segredo.expira || segredo.expira - 60_000 > agora) return segredo.acesso;
  if (!segredo.renovar || (segredo.renovarExpira && segredo.renovarExpira <= agora) || !githubAppConfigurado(env)) {
    await apagarLinha(env, linha.usuario);
    return null;
  }
  try {
    const d = await postarGithub(buscar, "https://github.com/login/oauth/access_token", {
      client_id: env.GITHUB_APP_CLIENT_ID, client_secret: env.GITHUB_APP_CLIENT_SECRET,
      grant_type: "refresh_token", refresh_token: segredo.renovar,
    });
    const novo = segredoDosTokens(d, agora);
    await env.DB.prepare("UPDATE one_github SET cofre = ? WHERE usuario = ?")
      .bind(await cifrar(env, { tipo: "github-one", ...novo }), linha.usuario).run();
    return novo.acesso;
  } catch (e) {
    if (e instanceof ErroForge && e.codigo === "github_indisponivel") throw e;
    await apagarLinha(env, linha.usuario);
    return null;
  }
}

/** Fonte do Forge para quem conectou o GitHub (ou null). Usado por tratarForge. */
export async function fonteGithubDoUsuario(env, usuario, { buscar = fetch, agora = Date.now() } = {}) {
  const linha = await lerLinha(env, usuario);
  if (!linha) return null;
  const token = await tokenValido(env, linha, { buscar, agora });
  if (!token) return null;
  return fonteDoUsuario({ token, usuario, versao: linha.atualizado, escolhidos: JSON.parse(linha.escolhidos || "[]") });
}

/** Repositórios que o app do GitHub pode ler para esta pessoa. */
async function reposDisponiveis(buscar, token) {
  const lista = await lerComToken(buscar, token, "/user/repos?sort=pushed&direction=desc&per_page=100");
  return (Array.isArray(lista) ? lista : [])
    .filter((r) => NOME_COMPLETO.test(String(r.full_name || "")))
    .map((r) => ({ completo: String(r.full_name), nome: String(r.name || "").slice(0, 100), privado: Boolean(r.private) }));
}

/** Volta do GitHub (sem sessão no cabeçalho: é um redirecionamento do navegador). */
export async function retornoDoGithub(env, url, { buscar = fetch, agora = Date.now() } = {}) {
  const destino = new URL(urlDoOne(env));
  const voltar = (resultado) => Response.redirect(`${destino.origin}${destino.pathname}?forge=${resultado}`, 302);
  if (!githubAppConfigurado(env)) return voltar("indisponivel");
  const estado = url.searchParams.get("state") || "";
  const codigo = url.searchParams.get("code") || "";
  if (!/^[a-f0-9]{48}$/.test(estado)) return voltar("erro");
  const linha = await env.DB.prepare("DELETE FROM one_github_estado WHERE estado = ? RETURNING usuario, criado")
    .bind(estado).first();
  if (!linha || agora - Number(linha.criado) > VALIDADE_ESTADO_MS) return voltar("expirou");
  if (!codigo || url.searchParams.get("error")) return voltar("cancelado");
  try {
    const d = await postarGithub(buscar, "https://github.com/login/oauth/access_token", {
      client_id: env.GITHUB_APP_CLIENT_ID, client_secret: env.GITHUB_APP_CLIENT_SECRET,
      code: codigo, redirect_uri: urlDeRetorno(url.origin),
    });
    const eu = await lerComToken(buscar, d.access_token, "/user");
    const login = String(eu?.login || "").slice(0, 100);
    if (!login) return voltar("erro");
    const cofre = await cifrar(env, { tipo: "github-one", ...segredoDosTokens(d, agora) });
    await env.DB.prepare(
      `INSERT INTO one_github (usuario, login, cofre, escolhidos, criado, atualizado) VALUES (?, ?, ?, '[]', ?, ?)
       ON CONFLICT(usuario) DO UPDATE SET login = excluded.login, cofre = excluded.cofre, atualizado = excluded.atualizado`,
    ).bind(linha.usuario, login, cofre, agora, agora).run();
    return voltar("conectado");
  } catch {
    return voltar("erro");
  }
}

/**
 * Rotas da conexão (sessão do Vetorial ID já validada):
 *   GET    /id/forge/conexao       estado (nunca o token)
 *   POST   /id/forge/conectar      endereço de autorização no GitHub
 *   GET    /id/forge/disponiveis   repositórios que o app pode ler
 *   PUT    /id/forge/escolhidos    { repos: ["dono/nome", ...] }
 *   DELETE /id/forge/conexao       desconecta e revoga no GitHub
 */
export async function tratarConexaoGithub(env, { caminho, url, metodo, usuario, ehAdministrador, lerCorpo, buscar = fetch, agora = Date.now() }) {
  if (!["/id/forge/conexao", "/id/forge/conectar", "/id/forge/disponiveis", "/id/forge/escolhidos"].includes(caminho)) return null;

  if (caminho === "/id/forge/conexao" && metodo === "GET") {
    const linha = await lerLinha(env, usuario);
    return {
      disponivel: githubAppConfigurado(env),
      administrador: Boolean(ehAdministrador),
      conectado: Boolean(linha),
      login: linha?.login || null,
      escolhidos: linha ? JSON.parse(linha.escolhidos || "[]") : [],
      instalarUrl: env.GITHUB_APP_SLUG && /^[a-z0-9-]{1,80}$/.test(env.GITHUB_APP_SLUG)
        ? `https://github.com/apps/${env.GITHUB_APP_SLUG}/installations/new` : null,
    };
  }

  if (caminho === "/id/forge/conectar" && metodo === "POST") {
    exigirApp(env);
    const estado = aleatorio(24);
    await env.DB.prepare("DELETE FROM one_github_estado WHERE criado < ?").bind(agora - VALIDADE_ESTADO_MS).run();
    await env.DB.prepare("INSERT INTO one_github_estado (estado, usuario, criado) VALUES (?, ?, ?)")
      .bind(estado, usuario, agora).run();
    const u = new URL("https://github.com/login/oauth/authorize");
    u.searchParams.set("client_id", env.GITHUB_APP_CLIENT_ID);
    u.searchParams.set("redirect_uri", urlDeRetorno(url.origin));
    u.searchParams.set("state", estado);
    u.searchParams.set("allow_signup", "false");
    return { url: u.toString() };
  }

  if (caminho === "/id/forge/disponiveis" && metodo === "GET") {
    const linha = await lerLinha(env, usuario);
    if (!linha) throw new ErroForge(403, "github_nao_conectado", "Esta conta ainda não tem um GitHub conectado ao Vetorial One.");
    const token = await tokenValido(env, linha, { buscar, agora });
    if (!token) throw new ErroForge(403, "github_nao_conectado", "A conexão com o GitHub expirou. Conecte de novo.");
    return { repos: await reposDisponiveis(buscar, token) };
  }

  if (caminho === "/id/forge/escolhidos" && metodo === "PUT") {
    const linha = await lerLinha(env, usuario);
    if (!linha) throw new ErroForge(403, "github_nao_conectado", "Esta conta ainda não tem um GitHub conectado ao Vetorial One.");
    const d = await lerCorpo();
    const pedidos = Array.isArray(d?.repos) ? d.repos.map(String) : null;
    if (!pedidos || pedidos.length > MAX_ESCOLHIDOS || pedidos.some((x) => !NOME_COMPLETO.test(x))) {
      throw new ErroForge(400, "escolha_invalida", `Escolha até ${MAX_ESCOLHIDOS} repositórios válidos.`);
    }
    const token = await tokenValido(env, linha, { buscar, agora });
    if (!token) throw new ErroForge(403, "github_nao_conectado", "A conexão com o GitHub expirou. Conecte de novo.");
    const podem = new Map((await reposDisponiveis(buscar, token)).map((r) => [r.completo.toLowerCase(), r.completo]));
    const escolhidos = [...new Set(pedidos.map((x) => x.toLowerCase()))].filter((x) => podem.has(x)).map((x) => podem.get(x));
    await env.DB.prepare("UPDATE one_github SET escolhidos = ?, atualizado = ? WHERE usuario = ?")
      .bind(JSON.stringify(escolhidos), Math.max(agora, Number(linha.atualizado) + 1), usuario).run();
    return { escolhidos };
  }

  if (caminho === "/id/forge/conexao" && metodo === "DELETE") {
    const linha = await lerLinha(env, usuario);
    if (linha && githubAppConfigurado(env)) {
      try {
        const segredo = await decifrar(env, linha.cofre);
        // Revoga a autorização no GitHub; mesmo se falhar, o token some daqui.
        await comPrazo(`https://api.github.com/applications/${encodeURIComponent(env.GITHUB_APP_CLIENT_ID)}/grant`, {
          method: "DELETE",
          headers: {
            Authorization: `Basic ${btoa(`${env.GITHUB_APP_CLIENT_ID}:${env.GITHUB_APP_CLIENT_SECRET}`)}`,
            Accept: "application/vnd.github+json", "User-Agent": "vetorial-one-forge", "Content-Type": "application/json",
          },
          body: JSON.stringify({ access_token: segredo.acesso }),
        }, 15000, buscar);
      } catch { /* o token é apagado de qualquer jeito */ }
    }
    await apagarLinha(env, usuario);
    return { conectado: false };
  }

  throw new ErroForge(405, "metodo_nao_permitido", "Método não permitido.");
}
