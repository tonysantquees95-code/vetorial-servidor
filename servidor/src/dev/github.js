// Dados dos repositórios para o Painel Dev: métricas de código, estado dos builds e APKs publicados.
// Usa o GITHUB_TOKEN (só leitura) do Worker. Tudo guardado em cache por alguns minutos.
import { comPrazo } from "../prazo.js";
import { numeroSemverOuLegado } from "../atualizacao.js";
export const REPO_VENUS = "tonysantquees95-code/mayvis-ai";
export const REPO_VINDEX = "tonysantquees95-code/vlop-clean";
export const REPO_VORTEX = "tonysantquees95-code/royalhub";
export const REPO_VELOX = "tonysantquees95-code/15-browser";
export const REPO_DRIVE = "tonysantquees95-code/vetorial-drive";
export const REPO_VOXIX = "tonysantquees95-code/voxix";
export const REPO_VYNTEM = "tonysantquees95-code/vyntenial";
export const REPO_VYNX = "tonysantquees95-code/deepnux";
export const REPO_VIBEMUSIC = "tonysantquees95-code/vibemusic-hub";
export const REPO_VSPACE = "tonysantquees95-code/v-space";
export const REPO_VETOGOSHI = "tonysantquees95-code/vetogoshi";
export const REPO_AETHERIS = "tonysantquees95-code/aetheris";
export const REPO_BRAZZUCA = "tonysantquees95-code/brazzuca";
export const REPO_VEXPERYON = "tonysantquees95-code/vexperyon";
export const REPO_DEV_CENTER = "tonysantquees95-code/vetorial-dev-center";
export const REPO_SERVIDOR = "tonysantquees95-code/vetorial-servidor";
export const REPO_DESEJO = "tonysantquees95-code/desejo-de-intimidade";
export const REPO_MARVIN = "tonysantquees95-code/marvin";
export const REPO_MUDANUX = "tonysantquees95-code/mudanux";
export const REPO_ONE = "tonysantquees95-code/vetorial-one";

/** Projetos do ecossistema. Vlop Clean e RoyalHub ganham repositório pelo painel (dev_config "repo:<id>") ou pela variável do Worker. */
export const PROJETOS = [
  {
    id: "venus", nome: "Mayvis AI", repo: REPO_VENUS,
    descricao: "Assistente comercial e plataforma do lojista: app Android, web/PWA, Windows, iOS e servidor.",
    apks: [
      { app: "venus", rotulo: "Mayvis AI (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /\.apk$/i.test(n) && !/robo|dev/i.test(n) },
      { app: "windows", rotulo: "Mayvis AI (Windows)", tag: /^win-1\.(\d+)$/, arquivo: (n) => /\.exe$/i.test(n) },
      { app: "mac", rotulo: "Mayvis AI (Mac)", tag: /^mac-1\.(\d+)$/, arquivo: (n) => /\.dmg$/i.test(n) },
    ],
  },
  {
    id: "devcenter", nome: "Painel Dev", repo: REPO_DEV_CENTER,
    descricao: "Este painel: site (PWA) e APK Dev do administrador.",
    apks: [{ app: "dev", rotulo: "Vetorial Dev (este painel)", tag: /^dev-1\.(\d+)$/, arquivo: (n) => /\.apk$/i.test(n) }],
  },
  {
    id: "vindex", nome: "Vlop Clean Universal Tools", repo: REPO_VINDEX,
    descricao: "Arquivos, documentos, ferramentas de PDF, cofre e desempenho (Windows e Android).",
    apks: [
      { app: "vindex-android", rotulo: "Vlop Clean (Android)", tag: /^1\.(\d+)$/, arquivo: (n) => /^Vindex\.apk$/i.test(n) },
      { app: "vindex-windows", rotulo: "Vlop Clean (Windows)", tag: /^1\.(\d+)$/, arquivo: (n) => /^VindexSetup\.exe$/i.test(n) },
      { app: "vindex-linux", rotulo: "Vlop Clean (Linux)", tag: /^1\.(\d+)$/, arquivo: (n) => /^Vindex\.deb$/i.test(n) },
    ],
  },
  { id: "vortex", nome: "RoyalHub · Jogos e Voxix", repo: REPO_VORTEX, descricao: "Jogos retrô com Modo Jogo, saves na nuvem e voz da Mayvis AI; o Voxix é o chat dentro dele (Windows e Android).", apks: [
      { app: "vortex-android", rotulo: "RoyalHub (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Vortex\.apk$/i.test(n) },
      { app: "vortex-windows", rotulo: "RoyalHub (Windows)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VortexSetup\.exe$/i.test(n) },
    ] },  { id: "velox", nome: "15 Browser", repo: REPO_VELOX, descricao: "Navegador da Vetorial Tech nas edições Gaming e Pro (Android e Windows).", apks: [
      { app: "velox-android", rotulo: "15 Browser (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Velox\.apk$/i.test(n) },
      { app: "velox-windows", rotulo: "15 Browser (Windows)", tag: /^windows-1\.(\d+)$/, arquivo: (n) => /^Velox-Instalador-.*\.exe$/i.test(n) },
    ] },
  { id: "drive", nome: "Vetorial Drive", repo: REPO_DRIVE, descricao: "Nuvem da conta Vetorial ID para documentos e ROMs (2 GB por arquivo): app Android; o RoyalHub usa o mesmo espaço.", apks: [
      { app: "drive-android", rotulo: "Vetorial Drive (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VetorialDrive\.apk$/i.test(n) },
    ] },
  { id: "voxix", nome: "Voxix · agora dentro do RoyalHub", repo: REPO_VOXIX, descricao: "Não é mais um app separado. Fica listado só como histórico: não conta nos builds nem gera aviso.", arquivado: true, apks: [
      { app: "voxix-android", rotulo: "Voxix (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Voxix\.apk$/i.test(n) },
      { app: "voxix-windows", rotulo: "Voxix (Windows)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VoxixSetup\.exe$/i.test(n) },
    ] },
  { id: "vspace", nome: "V-Space Launcher · antigo", repo: REPO_VSPACE, descricao: "Launcher encerrado. Fica listado só como histórico: não conta nos builds nem gera aviso.", arquivado: true, apks: [
      { app: "vspace-android", rotulo: "V-Space (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^V-Space\.apk$/i.test(n) },
    ] },
  { id: "aetheris", nome: "Aetheris · RPG de criaturas", repo: REPO_AETHERIS, descricao: "RPG 3D de exploração, captura e batalha por turnos (Godot, Android).", apks: [
      { app: "aetheris-android", rotulo: "Aetheris (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Aetheris\.apk$/i.test(n) },
    ] },
  { id: "brazzuca", nome: "Brazzuca · Jogos de mesa", repo: REPO_BRAZZUCA, descricao: "13 jogos de mesa (Jong, dominó, damas, truco, xadrez e mais), em Android e web.", apks: [
      { app: "brazzuca-android", rotulo: "Brazzuca (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Brazzuca\.apk$/i.test(n) },
    ] },
  { id: "vetogoshi", nome: "Vetogoshi · Bichinho virtual", repo: REPO_VETOGOSHI, descricao: "Jogo de bichinho virtual com minijogos, casa para decorar e avisos de cuidados (Android).", apks: [
      { app: "vetogoshi-android", rotulo: "Vetogoshi (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Vetogoshi\.apk$/i.test(n) },
    ] },
  { id: "vyntem", nome: "Vyntenial · Finanças com IA", repo: REPO_VYNTEM, descricao: "Controle de gastos com inteligência artificial: lança por frase ou foto da nota, contas, cartões, calendário e gráficos (Android e Windows).", apks: [
      { app: "vyntem-android", rotulo: "Vyntenial (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Vyntem\.apk$/i.test(n) },
      { app: "vyntem-windows", rotulo: "Vyntenial (Windows)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VyntemSetup\.exe$/i.test(n) },
    ] },
  { id: "vexperyon", nome: "Vexperyon · Testes do Painel Dev", repo: REPO_VEXPERYON, descricao: "Testa os apps da suíte num Android virtual e mostra capturas e relatório (Android, Windows e web).", foraDoStatus: ["Laboratório de testes"], apks: [
      { app: "vexperyon-android", rotulo: "Vexperyon (Android)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Vexperyon\.apk$/i.test(n) },
      { app: "vexperyon-windows", rotulo: "Vexperyon (Windows)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VexperyonSetup\.exe$/i.test(n) },
    ] },
  { id: "marvin", nome: "Marvin · Mordomo da suíte", repo: REPO_MARVIN, descricao: "Assistente pessoal e mordomo por voz (\"Ei Marvin\") ou texto: Android, Windows e Linux com as mesmas funções.", apks: [
      { app: "marvin-android", rotulo: "Marvin (Android)", tag: /^android-1\.(\d+)$/, arquivo: (n) => /^Marvin\.apk$/i.test(n) },
      { app: "marvin-windows", rotulo: "Marvin (Windows)", tag: /^pc-1\.(\d+)$/, arquivo: (n) => /^MarvinSetup\.exe$/i.test(n) },
      { app: "marvin-linux", rotulo: "Marvin (Linux)", tag: /^pc-1\.(\d+)$/, arquivo: (n) => /^Marvin\.deb$/i.test(n) },
    ] },
  { id: "mudanux", nome: "Mudanux · Mudança do Windows para o Linux", repo: REPO_MUDANUX, descricao: "App grátis que leva arquivos e favoritos dos navegadores do Windows para qualquer Linux e mostra o que usar no lugar de cada programa.", apks: [
      { app: "mudanux-windows", rotulo: "Mudanux (Windows)", tag: /^1\.(\d+)$/, arquivo: (n) => /^MudanuxSetup\.exe$/i.test(n) },
      { app: "mudanux-portatil", rotulo: "Mudanux (Windows portátil)", tag: /^1\.(\d+)$/, arquivo: (n) => /^MudanuxPortatil\.exe$/i.test(n) },
      { app: "mudanux-linux", rotulo: "Mudanux (Linux .deb)", tag: /^1\.(\d+)$/, arquivo: (n) => /^Mudanux\.deb$/i.test(n) },
      { app: "mudanux-rpm", rotulo: "Mudanux (Linux .rpm)", tag: /^1\.(\d+)$/, arquivo: (n) => /^Mudanux\.rpm$/i.test(n) },
      { app: "mudanux-appimage", rotulo: "Mudanux (Linux AppImage)", tag: /^1\.(\d+)$/, arquivo: (n) => /^Mudanux\.AppImage$/i.test(n) },
    ] },
  { id: "one", nome: "Vetorial One · Ambiente para desenvolvedores", repo: REPO_ONE, descricao: "App web instalável (PWA) para desenvolvedores: projetos do GitHub, barra Ctrl K da Mayvis e o Marvin como mordomo no PC. Não tem APK: abre no navegador e se instala na tela inicial.", apks: [] },
  { id: "vynx", nome: "DeepNux", repo: REPO_VYNX, descricao: "Espaço para desenvolver e testar no computador (Linux e Windows).", apks: [
      { app: "vynx-windows", rotulo: "DeepNux (Windows)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VynxSetup\.exe$/i.test(n) },
      { app: "vynx-linux", rotulo: "DeepNux (Linux)", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VynxOS\.deb$/i.test(n) },
    ] },
  { id: "vibemusic", nome: "VibeMusic Hub", repo: REPO_VIBEMUSIC, descricao: "Todos os seus streamings de música (Deezer, Spotify e outros) num app só para Linux. Instalador .deb (Mint, Ubuntu, Debian), AppImage (qualquer distro) e .rpm (Fedora e derivados), quando a versão trouxer. Tags em semver (v0.2.0) e o formato antigo v1.N.", apks: [
      { app: "vibemusic-linux", rotulo: "VibeMusic Hub (Linux .deb)", tag: /^v?(?:\d+\.\d+\.\d+|1\.\d+)$/, numero: numeroSemverOuLegado, arquivo: (n) => /^vibemusic-hub.*\.deb$/i.test(n) },
      { app: "vibemusic-appimage", rotulo: "VibeMusic Hub (AppImage)", tag: /^v?(?:\d+\.\d+\.\d+|1\.\d+)$/, numero: numeroSemverOuLegado, arquivo: (n) => /^vibemusic-hub.*\.AppImage$/i.test(n) },
      { app: "vibemusic-rpm", rotulo: "VibeMusic Hub (Linux .rpm)", tag: /^v?(?:\d+\.\d+\.\d+|1\.\d+)$/, numero: numeroSemverOuLegado, arquivo: (n) => /^vibemusic-hub.*\.rpm$/i.test(n) },
    ] },
  { id: "servidor", nome: "Servidor · Vetorial Tech", repo: REPO_SERVIDOR, descricao: "O servidor único (login, assinaturas, IA, atualização dos apps, Painel Dev) e o site vetorial.tech. Se ele cair, tudo para: fique de olho no build.", apks: [] },
  { id: "desejo", nome: "Desejo de Intimidade", repo: REPO_DESEJO, descricao: "Loja online (site, banco e cobrança) e app de celular da loja. O app baixa pelo próprio site da loja.", apks: [] },
];

export const REPO_VALIDO = /^[A-Za-z0-9_.-]{1,60}\/[A-Za-z0-9_.-]{1,100}$/;

export function gh(env, caminho, extra = {}) {
  return comPrazo(`https://api.github.com${caminho}`, {
    ...extra,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, "User-Agent": "venus-servidor", "X-GitHub-Api-Version": "2022-11-28", Accept: "application/vnd.github+json", ...(extra.headers || {}) },
  }, 20000);
}

/** Cache de poucos minutos na borda (some em testes, onde não há caches.default). */
export async function comCache(chave, ttl, buscar) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const req = new Request(`https://cache.venus/dev/${encodeURIComponent(chave)}`);
  if (cache) {
    const g = await cache.match(req);
    if (g) return g.json();
  }
  const v = await buscar();
  if (cache && v !== undefined) await cache.put(req, new Response(JSON.stringify(v), { headers: { "cache-control": `max-age=${ttl}` } }));
  return v;
}

const TEXTO = /\.(kt|java|xml|json|m?[jt]sx?|html|css|sql|ya?ml|toml|md|mjs|cjs|sh|gradle|kts|py)$/i;
const IGNORADOS = /(^|\/)(node_modules|dist|dist-desktop|build|android|\.gradle)\/|package-lock\.json$|\.map$/;

/** Estimativa quando ainda não existe o arquivo exato do CI: arquivos de texto do repositório e linhas por tamanho (~34 bytes/linha). */
export function estimarPelaArvore(arvore) {
  const blobs = (arvore || []).filter((x) => x.type === "blob" && TEXTO.test(x.path) && !IGNORADOS.test(x.path));
  const porLinguagem = {};
  let linhas = 0;
  for (const b of blobs) {
    const l = Math.max(1, Math.round((b.size || 0) / 34));
    const ext = (b.path.match(/\.([A-Za-z]+)$/) || [, "outros"])[1].toLowerCase();
    const p = (porLinguagem[ext] ||= { nome: ext, arquivos: 0, linhas: 0 });
    p.arquivos++; p.linhas += l; linhas += l;
  }
  return { arquivos: blobs.length, linhas, linguagens: Object.values(porLinguagem).sort((a, b) => b.linhas - a.linhas).slice(0, 8), fonte: "estimado", atualizado: 0 };
}

async function baixarAsset(env, repo, asset) {
  const r = await gh(env, `/repos/${repo}/releases/assets/${asset.id}`, { headers: { Accept: "application/octet-stream" }, redirect: "manual" });
  const link = r.headers.get("location");
  return link ? comPrazo(link, {}, 20000) : r;
}

/** Métricas de código: o CI publica o número exato (release "metricas"); sem ele, estimativa pela árvore do Git. */
export async function metricasDoRepo(env, repo) {
  return comCache(`metricas:${repo}`, 600, async () => {
    try {
      const rel = await gh(env, `/repos/${repo}/releases/tags/metricas`);
      if (rel.ok) {
        const a = ((await rel.json()).assets || []).find((x) => x.name === "metricas.json");
        if (a) {
          const d = await (await baixarAsset(env, repo, a)).json();
          if (d && typeof d.linhas === "number") return { arquivos: d.arquivos, linhas: d.linhas, linguagens: (d.linguagens || []).slice(0, 8), pastas: (d.pastas || []).slice(0, 8), commit: d.commit || "", fonte: "ci", atualizado: Date.parse(d.quando) || 0 };
        }
      }
      const t = await gh(env, `/repos/${repo}/git/trees/HEAD?recursive=1`);
      if (t.ok) return estimarPelaArvore((await t.json()).tree);
    } catch (e) {
      console.error("metricas", repo, e && e.message);
    }
    return null;
  });
}

/** Último resultado de cada workflow (build do APK, servidor, web). */
/** Último motivo de falha ao ler os builds de cada repositório (o painel mostra no lugar de "Sem build"). */
export const falhaDosBuilds = new Map();

/** Execuções do Dependabot (testes das propostas de atualização e a tarefa que as cria) não dizem se o app está bem:
 *  nada disso entrou na versão principal. Ficam fora da lista, do estado e dos avisos; no GitHub continuam visíveis. */
export const ehDoDependabot = (run) =>
  String(run.head_branch || "").startsWith("dependabot/") || (run.event === "dynamic" && run.actor?.login === "dependabot[bot]");

export async function buildsDoRepo(env, repo) {
  return comCache(`builds:${repo}`, 120, async () => {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      try {
        const r = await gh(env, `/repos/${repo}/actions/runs?per_page=60`);
        if (!r.ok) {
          const msg = String(((await r.json().catch(() => ({}))) || {}).message || "").slice(0, 110);
          falhaDosBuilds.set(repo, `o GitHub respondeu ${r.status}: ${msg}${r.headers.get("x-ratelimit-remaining") === "0" ? " · limite de uso esgotado" : ""}`);
          continue;
        }
        const vistos = new Map();
        for (const x of (await r.json()).workflow_runs || []) {
          if (ehDoDependabot(x)) continue;
          // O fluxo é o ARQUIVO (workflow_id), não o nome: uma execução com o YAML quebrado vem com o caminho no lugar do nome
          // e, se contasse como outro fluxo, a falha velha ficaria vermelha para sempre mesmo com todos os builds seguintes verdes.
          const fluxo = x.workflow_id != null ? `id:${x.workflow_id}` : x.name;
          const nomeBom = !String(x.name || "").startsWith(".github/");
          const atual = vistos.get(fluxo);
          if (!atual) vistos.set(fluxo, { id: x.id, workflow: x.name, estado: x.status, resultado: x.conclusion, numero: x.run_number, commit: String(x.head_sha || "").slice(0, 7), quando: Date.parse(x.updated_at) || 0, url: x.html_url, manual: x.event === "workflow_dispatch" });
          else if (nomeBom && String(atual.workflow).startsWith(".github/")) atual.workflow = x.name; // mostra o nome de verdade do fluxo
        }
        falhaDosBuilds.delete(repo);
        return [...vistos.values()];
      } catch (e) {
        falhaDosBuilds.set(repo, String((e && e.message) || e).slice(0, 80));
        console.error("builds", repo, e && e.message);
      }
    }
    return undefined; // falha não vai para o cache: a próxima leitura tenta de novo e guarda o motivo
  });
}

/** Quanto de uma compilação já andou, pelos passos dos jobs (puro, testado). Sem passos ainda, cada job conta como um passo. */
export function percentualDosJobs(jobs) {
  let total = 0, feitos = 0, atual = "";
  for (const j of jobs || []) {
    const passos = Array.isArray(j.steps) && j.steps.length ? j.steps : [{ name: j.name, status: j.status }];
    for (const p of passos) {
      total++;
      if (p.status === "completed") feitos++;
      else if (!atual && p.status === "in_progress") atual = p.name || "";
    }
  }
  return { percentual: total ? Math.min(99, Math.round((feitos / total) * 100)) : 0, etapa: atual };
}

/** Progresso da compilação em andamento (null se nada está compilando). */
export async function progressoDoBuild(env, repo, builds) {
  const b = (builds || []).find((x) => x.estado !== "completed" && x.id);
  if (!b) return null;
  return comCache(`jobs:${repo}:${b.id}`, 15, async () => {
    try {
      const r = await gh(env, `/repos/${repo}/actions/runs/${b.id}/jobs?per_page=30`);
      if (!r.ok) return { workflow: b.workflow, percentual: 0, etapa: "" };
      return { workflow: b.workflow, ...percentualDosJobs((await r.json()).jobs) };
    } catch (e) {
      console.error("jobs", repo, e && e.message);
      return { workflow: b.workflow, percentual: 0, etapa: "" };
    }
  });
}

/** Resume a lista de builds num único estado: falhou > rodando > ok.
 *  Falha de uma execução manual (ferramentas como "Guardar a chave antiga") continua aparecendo na lista, mas não marca o projeto inteiro como "Build falhou". */
/** Builds que dizem se o PROJETO está bem: sem os fluxos que só testam outras coisas (`foraDoStatus`). */
export const buildsDoStatus = (projeto, builds) => builds && builds.filter((b) => !(projeto.foraDoStatus || []).includes(b.workflow));

export function estadoGeral(builds) {
  if (!builds || !builds.length) return "desconhecido";
  if (builds.some((b) => !b.manual && b.estado === "completed" && ["failure", "timed_out", "startup_failure"].includes(b.resultado))) return "falhou";
  if (builds.some((b) => b.estado !== "completed")) return "rodando";
  return "ok";
}

/** Último motivo de falha ao ler as versões (releases) de cada repositório. */
export const falhaDasVersoes = new Map();

export async function listaDeVersoes(env, repo) {
  return comCache(`releases:${repo}`, 300, async () => {
    let r;
    try { r = await gh(env, `/repos/${repo}/releases?per_page=100`); } catch (e) { falhaDasVersoes.set(repo, String((e && e.message) || e).slice(0, 80)); return undefined; }
    if (r.ok) { falhaDasVersoes.delete(repo); return await r.json(); }
    const msg = String(((await r.json().catch(() => ({}))) || {}).message || "").slice(0, 110);
    falhaDasVersoes.set(repo, `o GitHub respondeu ${r.status}: ${msg}`);
    return undefined; // falha não vai para o cache
  });
}

/** Versão mais nova de cada APK do projeto (número, página da versão e tamanho). */
export function apksDoProjeto(projeto, lista) {
  return projeto.apks.map((a) => {
    let melhor = null;
    for (const r of lista || []) {
      if (r.draft) continue;
      const m = a.tag.exec(r.tag_name || "");
      if (!m) continue;
      const arq = (r.assets || []).find((x) => a.arquivo(x.name));
      const numero = a.numero ? a.numero(r.tag_name) : Number(m[1]);
      if (arq && numero != null && (!melhor || numero > melhor.numero)) melhor = { numero, tag: r.tag_name, pagina: r.html_url, tamanho: arq.size || 0, publicado: Date.parse(r.published_at) || 0, arquivoId: arq.id };
    }
    return { app: a.app, rotulo: a.rotulo, versao: melhor ? { numero: melhor.numero, tag: melhor.tag, pagina: melhor.pagina, tamanho: melhor.tamanho, publicado: melhor.publicado } : null, _id: melhor && melhor.arquivoId };
  });
}

/** Link temporário (poucos minutos) para baixar o APK direto do GitHub. */
export async function linkDoApk(env, repo, assetId) {
  const d = await gh(env, `/repos/${repo}/releases/assets/${assetId}`, { headers: { Accept: "application/octet-stream" }, redirect: "manual" });
  return d.headers.get("location") || "";
}
