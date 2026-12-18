// Qual é a versão mais nova de cada app, a partir da lista de publicações do GitHub.
// Mayvis AI (mayvis-ai): tags 1.N (APK), win-1.N (instalador Windows), mac-1.N (instalador Mac), robo-1.N.
// Vlop Clean (público, vlop-clean): tags 1.N com Vindex.apk e VindexSetup.exe (nomes de arquivo antigos, de propósito).
// Os ids internos (venus, vindex-android, vortex-*, velox-*, vyntem-*, vynx-*) NÃO mudam: os apps instalados pedem por eles.

export const REPO_DA_VENUS = "tonysantquees95-code/mayvis-ai";
export const REPO_DO_VINDEX = "tonysantquees95-code/vlop-clean";
export const REPO_DO_VORTEX = "tonysantquees95-code/royalhub";
export const REPO_DO_DRIVE = "tonysantquees95-code/vetorial-drive";
export const REPO_DO_VELOX = "tonysantquees95-code/15-browser";
export const REPO_DO_VYNTEM = "tonysantquees95-code/vyntenial";
export const REPO_DO_VYNX = "tonysantquees95-code/deepnux";
export const REPO_DO_VOXIX = "tonysantquees95-code/voxix";
export const REPO_DO_VIBEMUSIC = "tonysantquees95-code/vibemusic-hub";
export const REPO_DO_VSPACE = "tonysantquees95-code/v-space";
export const REPO_DO_VETOGOSHI = "tonysantquees95-code/vetogoshi";
export const REPO_DO_AETHERIS = "tonysantquees95-code/aetheris";
export const REPO_DO_VEXPERYON = "tonysantquees95-code/vexperyon";
export const REPO_DO_BRAZZUCA = "tonysantquees95-code/brazzuca";
export const REPO_DO_PAINEL = "tonysantquees95-code/vetorial-dev-center";
// Marvin (mordomo da suíte): repositório privado, tags android-1.N (Marvin.apk) e pc-1.N (Marvin.deb, MarvinSetup.exe); o link sai assinado pelo token do servidor.
export const REPO_DO_MARVIN = "tonysantquees95-code/marvin";
// Mudanux (mudança do Windows para o Linux, grátis): repositório privado, tags 1.N com Mudanux.deb, .rpm, .AppImage e MudanuxSetup.exe; link assinado pelo token do servidor.
export const REPO_DO_MUDANUX = "tonysantquees95-code/mudanux";

/** VibeMusic Hub publica em semver (v0.1.2, v0.2.0); o cadastro antigo esperava v1.N.
 *  O "numero" continua um inteiro comparável: semver vira maior*1e6 + menor*1e3 + correção
 *  e a tag legada v1.N conta como 1.N.0, então a ordenação entre os dois formatos é a da versão. */
export function numeroSemverOuLegado(tag) {
  const m = /^v?(?:(\d+)\.(\d+)\.(\d+)|1\.(\d+))$/.exec(String(tag || ""));
  if (!m) return null;
  if (m[4] !== undefined) return 1_000_000 + Number(m[4]) * 1_000;
  return Number(m[1]) * 1_000_000 + Number(m[2]) * 1_000 + Number(m[3]);
}
const TAG_VIBEMUSIC = /^v?(?:\d+\.\d+\.\d+|1\.\d+)$/;

const APPS = {
  venus: { repo: REPO_DA_VENUS, tag: /^v?1\.(\d+)$/, arquivo: (n) => /\.apk$/i.test(n) && !/robo/i.test(n) },
  windows: { repo: REPO_DA_VENUS, tag: /^win-1\.(\d+)$/, arquivo: (n) => /\.exe$/i.test(n) },
  mac: { repo: REPO_DA_VENUS, tag: /^mac-1\.(\d+)$/, arquivo: (n) => /\.dmg$/i.test(n) },
  robo: { repo: REPO_DA_VENUS, tag: /^robo-1\.(\d+)$/, arquivo: (n) => /^venusrobo\.apk$/i.test(n) },
  "vindex-android": { repo: REPO_DO_VINDEX, tag: /^v?1\.(\d+)$/, arquivo: (n) => /\.apk$/i.test(n), publico: true },
  "vindex-windows": { repo: REPO_DO_VINDEX, tag: /^v?1\.(\d+)$/, arquivo: (n) => /\.exe$/i.test(n), publico: true },
  "vindex-linux": { repo: REPO_DO_VINDEX, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Vindex\.deb$/i.test(n), publico: true },
  "vortex-android": { repo: REPO_DO_VORTEX, tag: /^v?1\.(\d+)$/, arquivo: (n) => /\.apk$/i.test(n), publico: true },
  "vortex-windows": { repo: REPO_DO_VORTEX, tag: /^v?1\.(\d+)$/, arquivo: (n) => /\.exe$/i.test(n), publico: true },
  "drive-android": { repo: REPO_DO_DRIVE, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VetorialDrive\.apk$/i.test(n) },
  "vyntem-android": { repo: REPO_DO_VYNTEM, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Vyntem\.apk$/i.test(n), publico: true },
  "vyntem-windows": { repo: REPO_DO_VYNTEM, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VyntemSetup\.exe$/i.test(n), publico: true },
  "voxix-android": { repo: REPO_DO_VOXIX, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Voxix\.apk$/i.test(n), publico: true },
  "vynx-windows": { repo: REPO_DO_VYNX, repoNoLink: "tonysantquees95-code/vynx", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VynxSetup\.exe$/i.test(n), publico: true },
  "vynx-linux": { repo: REPO_DO_VYNX, repoNoLink: "tonysantquees95-code/vynx", tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VynxOS\.deb$/i.test(n), publico: true },
  "vibemusic-linux": { repo: REPO_DO_VIBEMUSIC, tag: TAG_VIBEMUSIC, numero: numeroSemverOuLegado, arquivo: (n) => /^vibemusic-hub.*\.deb$/i.test(n), publico: true },
  "vibemusic-appimage": { repo: REPO_DO_VIBEMUSIC, tag: TAG_VIBEMUSIC, numero: numeroSemverOuLegado, arquivo: (n) => /^vibemusic-hub.*\.AppImage$/i.test(n), publico: true },
  "vibemusic-rpm": { repo: REPO_DO_VIBEMUSIC, tag: TAG_VIBEMUSIC, numero: numeroSemverOuLegado, arquivo: (n) => /^vibemusic-hub.*\.rpm$/i.test(n), publico: true },
  "voxix-windows": { repo: REPO_DO_VOXIX, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VoxixSetup\.exe$/i.test(n), publico: true },
  "vspace-android": { repo: REPO_DO_VSPACE, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^V-Space\.apk$/i.test(n), publico: true },
  "aetheris-android": { repo: REPO_DO_AETHERIS, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Aetheris\.apk$/i.test(n), publico: true },
  "brazzuca-android": { repo: REPO_DO_BRAZZUCA, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Brazzuca\.apk$/i.test(n), publico: true },
  "vetogoshi-android": { repo: REPO_DO_VETOGOSHI, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Vetogoshi\.apk$/i.test(n), publico: true },
  "vexperyon-android": { repo: REPO_DO_VEXPERYON, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Vexperyon\.apk$/i.test(n), publico: true },
  "vexperyon-windows": { repo: REPO_DO_VEXPERYON, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^VexperyonSetup\.exe$/i.test(n), publico: true },
  "paineldev-android": { repo: REPO_DO_PAINEL, tag: /^dev-1\.(\d+)$/, arquivo: (n) => /^VenusDev\.apk$/i.test(n), publico: true },
  "paineldev-windows": { repo: REPO_DO_PAINEL, tag: /^dev-1\.(\d+)$/, arquivo: (n) => /^VetorialDev-Setup\.exe$/i.test(n), publico: true },
  "velox-android": { repo: REPO_DO_VELOX, tag: /^v?1\.(\d+)$/, arquivo: (n) => /^Velox\.apk$/i.test(n), publico: true },
  "marvin-android": { repo: REPO_DO_MARVIN, tag: /^android-1\.(\d+)$/, arquivo: (n) => /^Marvin\.apk$/i.test(n) },
  // Marvin no computador: a mesma release pc-1.N traz o .deb (Linux) e o instalador do Windows.
  "marvin-linux": { repo: REPO_DO_MARVIN, tag: /^pc-1\.(\d+)$/, arquivo: (n) => /^Marvin\.deb$/i.test(n) },
  "marvin-windows": { repo: REPO_DO_MARVIN, tag: /^pc-1\.(\d+)$/, arquivo: (n) => /^MarvinSetup\.exe$/i.test(n) },
  "mudanux-windows": { repo: REPO_DO_MUDANUX, tag: /^1\.(\d+)$/, arquivo: (n) => /^MudanuxSetup\.exe$/i.test(n) },
  "mudanux-portatil": { repo: REPO_DO_MUDANUX, tag: /^1\.(\d+)$/, arquivo: (n) => /^MudanuxPortatil\.exe$/i.test(n) },
  "mudanux-linux": { repo: REPO_DO_MUDANUX, tag: /^1\.(\d+)$/, arquivo: (n) => /^Mudanux\.deb$/i.test(n) },
  "mudanux-rpm": { repo: REPO_DO_MUDANUX, tag: /^1\.(\d+)$/, arquivo: (n) => /^Mudanux\.rpm$/i.test(n) },
  "mudanux-appimage": { repo: REPO_DO_MUDANUX, tag: /^1\.(\d+)$/, arquivo: (n) => /^Mudanux\.AppImage$/i.test(n) },
  "velox-windows": { repo: REPO_DO_VELOX, tag: /^windows-1\.(\d+)$/, arquivo: (n) => /^Velox-Instalador-.*\.exe$/i.test(n), publico: true },
};

/** Link de download como o app instalado aceita: quase todos aceitam o repo novo; o DeepNux antigo
 *  só aceita a URL do repo antigo (vynx), então para ele o link volta com o nome antigo (o GitHub redireciona). */
export function linkDeDownload(cfg, link) {
  if (!cfg?.repoNoLink || !link) return link;
  return String(link).replace(`github.com/${cfg.repo}/`, `github.com/${cfg.repoNoLink}/`);
}

export const appConhecido = (app) => Object.prototype.hasOwnProperty.call(APPS, app) ? APPS[app] : null;

/** Maior número de versão que tenha o arquivo certo. Devolve { numero, r, apk } ou null. */
export function escolherVersao(lista, app) {
  const cfg = appConhecido(app);
  if (!cfg) return null;
  let melhor = null;
  for (const r of lista) {
    if (r.draft) continue;
    const m = cfg.tag.exec(r.tag_name || "");
    if (!m) continue;
    const apk = (r.assets || []).find((a) => cfg.arquivo(a.name));
    if (!apk) continue;
    const numero = cfg.numero ? cfg.numero(r.tag_name) : Number(m[1]);
    if (numero == null) continue;
    if (!melhor || numero > melhor.numero) melhor = { numero, r, apk };
  }
  return melhor;
}
