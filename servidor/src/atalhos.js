// Atalhos curtos e fáceis de digitar: /venus (página de download), /venus/android, /venus/windows e /paineldev. Também /voxix, /velox, /drive e /paineldev/android|windows.
export const PAINEL_DEV = "https://tonysantquees95-code.github.io/vetorial-dev-center/";

export const VETORIAL_ONE = "https://tonysantquees95-code.github.io/vetorial-one/";

export const VORTEX_BAIXAR = "https://github.com/tonysantquees95-code/royalhub/releases/latest/download";

export const VINDEX_BAIXAR = "https://github.com/tonysantquees95-code/vlop-clean/releases/latest/download";

export function ehAtalho(caminho) {
  return /^\/(venus|vindex|vortex)(\/(android|windows|web))?$|^\/venus\/mac$|^\/paineldev(\/(android|windows))?$|^\/(voxix|velox|vyntem)(\/(android|windows))?$|^\/(drive|vspace|vetogoshi|aetheris)(\/android)?$|^\/vexperyon\/(android|windows)$|^\/brazzuca\/android$|^\/vindex\/linux$|^\/deepnux(\/(windows|linux))?$|^\/vibemusic(\/(linux|appimage|rpm))?$|^\/marvin(\/(android|windows|linux))?$|^\/mudanux(\/(windows|portatil|linux|rpm|appimage))?$|^\/one$/i.test(caminho.toLowerCase());
}

const pagina = (origem) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mayvis AI · Vetorial Tech</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070B14;color:#e8ecf4;font:16px system-ui,sans-serif}main{max-width:420px;padding:24px;text-align:center}h1{margin:0 0 6px}p{color:#9aa6bd}a{display:block;margin:12px 0;padding:14px;border-radius:14px;background:#7c3aed;color:#fff;text-decoration:none;font-weight:600}a.s{background:#1b2436}.q{text-align:left;background:#0f1626;border:1px solid #1e2a44;border-radius:14px;padding:12px 14px;margin:12px 0;font-size:14px;color:#c4cde0}.q b{color:#fff}.q ul{margin:6px 0 0;padding-left:18px}</style></head>
<body><main><h1>Mayvis AI</h1><p>Assistente e central da sua loja. Baixe o app:</p>
<div class="q"><b>Android:</b> agora pela web, como assistente comercial. Abra o link e toque em Instalar para criar o atalho.</div>
<a href="${origem}/app/">Android: usar pela web</a><a href="${origem}/venus/windows">Baixar para Windows</a><a href="${origem}/venus/mac">Baixar para Mac</a>
<div class="q"><b>iPhone (pelo navegador):</b> assistente comercial, igual aos outros aparelhos. Abra o link, toque em Compartilhar e em "Adicionar à Tela de Início".</div>
<a href="${origem}/app/">Usar no navegador / iPhone</a>
<div class="q"><b>Como a Mayvis AI funciona:</b> a inteligência (conversa, PDF, áudio, fotos, imagens) já vem do nosso servidor, sem você criar chave nenhuma. Você só configura a loja e, se quiser publicar no Instagram, a conexão com a Meta.<ul><li>Instagram: posts e stories automáticos, acompanhamento de seguidores e criação de imagens. Sem resposta automática no direct: a Mayvis AI escreve e você copia e cola nas respostas rápidas.</li></ul></div>
<a class="s" href="${PAINEL_DEV}">Painel Dev (administrador)</a></main></body></html>`;

const paginaVortex = (origem) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RoyalHub · Vetorial Tech</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#04040a;color:#e8ecf4;font:16px system-ui,sans-serif}main{max-width:420px;padding:24px;text-align:center}h1{margin:0 0 6px;letter-spacing:.3em;text-shadow:0 0 24px #ff2a3d}p{color:#9aa6bd}a{display:block;margin:10px 0;padding:14px;border-radius:12px;background:#ff2a3d;color:#fff;text-decoration:none;font-weight:700}</style>
<body><main><h1>RoyalHub</h1><p>Central de jogos retrô. Baixe o app:</p>
<a href="${origem}/vortex/android">Baixar para Android</a><a href="${origem}/vortex/windows">Baixar para Windows</a></main></body></html>`;

const paginaVindex = (origem) => pagina(origem).replace("<h1>Mayvis AI</h1><p>Assistente e central da sua loja. Baixe o app:</p>", "<h1>Vlop Clean</h1><p>Otimizador e organizador de arquivos. Baixe o app:</p>").replace(`<a href="${origem}/app/">Android: usar pela web</a>`, `<a href="${origem}/vindex/android">Baixar para Android</a>`).replace(`${origem}/venus/windows`, `${origem}/vindex/windows`).replace("<title>Mayvis AI", "<title>Vlop Clean").replace(/<a href="[^"]*\/venus\/mac">[^<]*<\/a>/, "").replace(/<div class="q">[\s\S]*?<\/div>\n?/g, "").replace(/<a href="[^"]*\/app\/">[^<]*<\/a>/, "").replace('<a class="s"', `<a href="${origem}/vindex/linux">Baixar para Linux (.deb)</a><a class="s"`);

/** Páginas curtas de download dos apps que só têm atalho (Voxix, 15 Browser, Vetorial Drive). */
const APPS_COM_PAGINA = {
  deepnux: { nome: "DeepNux", frase: "Ambiente de desenvolvimento da Vetorial Tech. Baixe o app:", cor: "#22d3ee", botoes: [["linux", "Baixar para Linux (.deb)"], ["windows", "Baixar para Windows"]] },
  vibemusic: { nome: "VibeMusic Hub", frase: "Seus streamings de música num app só, para Linux. Escolha o formato:", cor: "#a78bfa", botoes: [["linux", "Baixar para Linux (.deb)"], ["appimage", "Baixar AppImage (qualquer Linux)"], ["rpm", "Baixar para Fedora (.rpm)"]], pagina: "vibemusic-hub.html" },
  voxix: { nome: "Voxix", frase: "Gaming chat da Vetorial Tech. Em breve: o download ainda não está liberado.", cor: "#ef2b3d", botoes: [] },
  velox: { nome: "15 Browser", frase: "Busca e central gamer. Baixe o app:", cor: "#19e3ff", botoes: [["android", "Baixar para Android"], ["windows", "Baixar para Windows"]] },
  vyntem: { nome: "Vyntenial", frase: "Finanças com inteligência artificial. Baixe o app:", cor: "#22E3C4", botoes: [["android", "Baixar para Android"], ["windows", "Baixar para Windows"]] },
  vspace: { nome: "V-Space", frase: "O launcher da suíte Vetorial. Sua tela inicial, do seu jeito. Baixe o app:", cor: "#22d3ee", botoes: [["android", "Baixar para Android"]] },
  aetheris: { nome: "Aetheris", frase: "RPG 3D de exploração e captura de criaturas. Em testes. Baixe o app:", cor: "#1f9e94", botoes: [["android", "Baixar para Android"]] },
  vetogoshi: { nome: "Vetogoshi", frase: "Seu bichinho virtual com minijogos. Baixe o app:", cor: "#e879f9", botoes: [["android", "Baixar para Android"]] },
  marvin: { nome: "Marvin", frase: "Seu mordomo pessoal da Vetorial Tech, por voz ou texto. Baixe o app:", cor: "#e8b44a", botoes: [["android", "Baixar para Android"], ["windows", "Baixar para Windows"], ["linux", "Baixar para Linux (.deb)"]] },
  mudanux: { nome: "Mudanux", frase: "Leve seus arquivos e favoritos do Windows para o Linux, grátis. No Windows, baixe para fazer a mudança; no Linux, para trazer tudo:", cor: "#3ddc97", botoes: [["windows", "Baixar para Windows"], ["portatil", "Windows sem instalar (portátil)"], ["linux", "Baixar para Linux (.deb)"], ["rpm", "Baixar para Fedora e openSUSE (.rpm)"], ["appimage", "Baixar AppImage (qualquer Linux)"]], pagina: "mudanux.html" },
  drive: { nome: "Vetorial Drive", frase: "Seus arquivos na nuvem da Vetorial Tech. Baixe o app:", cor: "#7c3aed", botoes: [["android", "Baixar para Android"]] },
};
const paginaDoApp = (origem, id) => {
  const a = APPS_COM_PAGINA[id];
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${a.nome} · Vetorial Tech</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#04040a;color:#e8ecf4;font:16px system-ui,sans-serif}main{max-width:420px;padding:24px;text-align:center}h1{margin:0 0 6px;text-shadow:0 0 24px ${a.cor}}p{color:#9aa6bd}a{display:block;margin:10px 0;padding:14px;border-radius:12px;background:${a.cor};color:#fff;text-decoration:none;font-weight:700}</style>
<body><main><h1>${a.nome}</h1><p>${a.frase}</p>${a.botoes.map(([plat, rot]) => `<a href="${origem}/${id}/${plat}">${rot}</a>`).join("")}${a.pagina ? `<a href="${origem}/${a.pagina}" style="background:#1b2436">Conhecer o ${a.nome}</a>` : ""}</main></body></html>`;
};

/** Resposta do atalho: a página /venus, ou um redirecionamento para o download / painel. */
export function responderAtalho(url, caminho) {
  const c = caminho.toLowerCase();
  const origem = url.origin;
  if (c === "/vindex/android") return Response.redirect(`${VINDEX_BAIXAR}/Vindex.apk`, 302);
  if (c === "/vindex/windows") return Response.redirect(`${VINDEX_BAIXAR}/VindexSetup.exe`, 302);
  if (c === "/vindex/linux") return Response.redirect(`${origem}/atualizacao?app=vindex-linux&baixar=1`, 302);
  if (c === "/deepnux/windows" || c === "/deepnux/linux") return Response.redirect(`${origem}/atualizacao?app=vynx-${c.slice(9)}&baixar=1`, 302);
  if (c === "/vibemusic/linux" || c === "/vibemusic/appimage" || c === "/vibemusic/rpm") return Response.redirect(`${origem}/atualizacao?app=vibemusic-${c.slice(11)}&baixar=1`, 302);
  if (c === "/marvin/android" || c === "/marvin/windows" || c === "/marvin/linux") return Response.redirect(`${origem}/atualizacao?app=marvin-${c.slice(8)}&baixar=1`, 302);
  const mx = /^\/mudanux\/(windows|portatil|linux|rpm|appimage)$/.exec(c);
  if (mx) return Response.redirect(`${origem}/atualizacao?app=mudanux-${mx[1]}&baixar=1`, 302);
  if (c === "/vortex/android") return Response.redirect(`${VORTEX_BAIXAR}/Vortex.apk`, 302);
  if (c === "/vortex/windows") return Response.redirect(`${VORTEX_BAIXAR}/VortexSetup.exe`, 302);
  if (c === "/vortex" || c === "/vortex/web") return new Response(paginaVortex(origem), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  if (c === "/vindex") return new Response(paginaVindex(origem), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  if (c === "/voxix" || c === "/voxix/android" || c === "/voxix/windows") return Response.redirect(`${origem}/voxix.html`, 302); // ainda não liberado: vai para a página "em breve"
  const m = /^\/(voxix|velox|vyntem|drive|vspace|vetogoshi|aetheris|brazzuca|vexperyon|paineldev)\/(android|windows)$/.exec(c);
  if (m) return Response.redirect(`${origem}/atualizacao?app=${m[1] === "drive" ? "drive" : m[1]}-${m[2]}&baixar=1`, 302);
  if (c === "/voxix" || c === "/velox" || c === "/vyntem" || c === "/drive" || c === "/vspace" || c === "/vetogoshi" || c === "/aetheris" || c === "/deepnux" || c === "/vibemusic" || c === "/marvin" || c === "/mudanux") return new Response(paginaDoApp(origem, c.slice(1)), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  if (c === "/one") return Response.redirect(VETORIAL_ONE, 302); // app web (PWA): não tem instalador, abre no navegador
  if (c === "/venus/web") return Response.redirect(`${origem}/app/`, 302);
  if (c === "/paineldev") return Response.redirect(PAINEL_DEV, 302);
  if (c === "/venus") return new Response(pagina(origem), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  const app = c.endsWith("/windows") ? "windows" : c.endsWith("/mac") ? "mac" : "venus";
  return Response.redirect(`${origem}/atualizacao?app=${app}&baixar=1`, 302);
}
