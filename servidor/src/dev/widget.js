// Widget do Pixo (Painel Dev no Android): um resumo pequeno dos builds, lido em segundo plano.
// A sessão do painel vale 12 horas, então o widget usa uma chave própria que SÓ lê este resumo.
// Guardamos apenas o hash da chave (dev_config "widget:<hash>"); sair do painel apaga a chave.
import { PROJETOS, buildsDoRepo, buildsDoStatus, estadoGeral } from "./github.js";
import { emailAdmin } from "./admin.js";

export const VALIDADE_DA_CHAVE_MS = 30 * 86_400_000;
export const MAX_CHAVES = 6; // uma por aparelho; a mais antiga sai
const FORMATO = /^pxw_[0-9a-f]{64}$/;

async function digerir(texto) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function criarChave(env, agora = Date.now()) {
  const a = crypto.getRandomValues(new Uint8Array(32));
  const chave = "pxw_" + [...a].map((x) => x.toString(16).padStart(2, "0")).join("");
  const expira = agora + VALIDADE_DA_CHAVE_MS;
  // o valor leva o e-mail do administrador: se o e-mail mudar, as chaves antigas deixam de valer
  await env.DB.prepare("INSERT INTO dev_config (chave, valor, atualizado) VALUES (?, ?, ?)")
    .bind(`widget:${await digerir(chave)}`, JSON.stringify({ expira, admin: emailAdmin(env) }), agora).run();
  await env.DB.prepare("DELETE FROM dev_config WHERE chave LIKE 'widget:%' AND (atualizado < ? OR chave NOT IN (SELECT chave FROM dev_config WHERE chave LIKE 'widget:%' ORDER BY atualizado DESC LIMIT ?))")
    .bind(agora - VALIDADE_DA_CHAVE_MS, MAX_CHAVES).run();
  return { chave, expira };
}

export async function apagarChave(env, chave) {
  if (FORMATO.test(String(chave || ""))) await env.DB.prepare("DELETE FROM dev_config WHERE chave = ?").bind(`widget:${await digerir(chave)}`).run();
  return { ok: true };
}

export async function chaveValida(env, chave, agora = Date.now()) {
  if (!FORMATO.test(String(chave || ""))) return false;
  const l = await env.DB.prepare("SELECT valor FROM dev_config WHERE chave = ?").bind(`widget:${await digerir(chave)}`).first();
  if (!l) return false;
  try {
    const v = JSON.parse(l.valor);
    return v.expira > agora && v.admin === emailAdmin(env);
  } catch { return false; }
}

const ERROS = ["failure", "timed_out", "startup_failure"];

/** Resumo dos builds. Projeto que não deu para ler conta em `semLeitura`: o widget nunca diz "tudo certo" no escuro. */
export async function resumoDoWidget(env, repoDe, agora = Date.now(), buscar = buildsDoRepo) {
  const falhas = [], rodando = [];
  let lidos = 0, semLeitura = 0;
  await Promise.all(PROJETOS.filter((p) => !p.arquivado).map(async (p) => {
    const repo = await repoDe(p);
    if (!repo) return;
    let builds;
    try { builds = env.GITHUB_TOKEN ? await buscar(env, repo) : undefined; } catch { builds = undefined; }
    if (!builds) { semLeitura++; return; }
    lidos++;
    builds = buildsDoStatus(p, builds);
    const nome = p.nome.split(" · ")[0];
    const estado = estadoGeral(builds);
    if (estado === "falhou") {
      const b = builds.find((x) => !x.manual && x.estado === "completed" && ERROS.includes(x.resultado));
      falhas.push({ projeto: nome, fluxo: b.workflow, numero: b.numero, quando: b.quando, url: b.url });
    }
    const andando = builds.find((x) => x.estado !== "completed");
    if (andando) rodando.push({ projeto: nome, fluxo: andando.workflow });
  }));
  falhas.sort((a, b) => b.quando - a.quando);
  rodando.sort((a, b) => a.projeto.localeCompare(b.projeto, "pt-BR"));
  return { gerado: agora, lidos, semLeitura, falhas, rodando };
}
