// Endereços usados pelo site. O servidor é o mesmo da Valenial AI.
window.VENUS = {
  api: "https://venus-servidor.tonysantquees95.workers.dev",
  precoMensal: "49,90",
  diasGratis: 7,
};
window.VENUS.entrar = (destino) => `${window.VENUS.api}/id?voltar=${encodeURIComponent(new URL(destino || "conta.html", location.href).href)}`;
window.VENUS.baixarAndroid = `${window.VENUS.api}/atualizacao?app=venus&baixar=1`;
window.VENUS.baixarWindows = `${window.VENUS.api}/atualizacao?app=windows&baixar=1`;
window.VENUS.baixarMac = `${window.VENUS.api}/atualizacao?app=mac&baixar=1`;
window.VENUS.web = `${window.VENUS.api}/app/`;

// Redes da Vetorial Tech. Preencha o endereço quando o Instagram existir: o link aparece sozinho em todas as páginas.
window.VENUS.instagram = "https://www.instagram.com/vetorial_tech/";

// fecha o menu "Apps/Grátis" ao tocar fora ou ao abrir o outro
(() => {
  const menus = () => document.querySelectorAll(".topo details.mn");
  document.addEventListener("click", (e) => { for (const m of menus()) if (m.open && !m.contains(e.target)) m.open = false; });
  document.addEventListener("toggle", (e) => { if (e.target.matches && e.target.matches("details.mn") && e.target.open) for (const m of menus()) if (m !== e.target) m.open = false; }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") for (const m of menus()) m.open = false; });
})();

// Conta quantas pessoas entraram no site (uma vez por página e por visita). Não guarda IP nem cookie: o servidor só conta visitantes do dia.
(() => {
  try {
    const p = location.pathname.replace(/^\/+/, "").replace(/\/index\.html$/, "/") || "inicio";
    const marca = `vt.visita.${p}`;
    if (sessionStorage.getItem(marca)) return;
    sessionStorage.setItem(marca, "1");
    const alvo = `${window.VENUS.api}/site/visita?p=${encodeURIComponent(p)}`;
    if (navigator.sendBeacon) navigator.sendBeacon(alvo, ""); else fetch(alvo, { method: "POST", keepalive: true, mode: "no-cors" });
  } catch { /* sem contador: o site funciona igual */ }
})();
