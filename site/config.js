// Endereços usados pelo site. O servidor é o mesmo da Mayvis AI.
window.VENUS = {
  api: location.origin,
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

// De onde a visita veio, numa lista curta: o utm_source do link (as postagens usam) ou o site que mandou a pessoa. Nada além do nome da origem.
function origemDaVisita(utm, referrer, host) {
  const lista = ["instagram", "google", "whatsapp", "facebook", "tiktok", "youtube", "busca", "indicacao"];
  const u = String(utm || "").trim().toLowerCase();
  if (u) { if (u === "ig") return "instagram"; if (u === "fb") return "facebook"; if (u === "wa") return "whatsapp"; return lista.includes(u) ? u : "outro"; }
  let r = "";
  try { r = new URL(referrer).hostname.toLowerCase(); } catch { return "direto"; }
  if (!r || r === host) return "direto";
  const tem = (...d) => d.some((x) => r === x || r.endsWith("." + x));
  if (tem("instagram.com")) return "instagram";
  if (tem("facebook.com", "fb.com", "fb.me")) return "facebook";
  if (tem("whatsapp.com", "wa.me")) return "whatsapp";
  if (tem("tiktok.com")) return "tiktok";
  if (tem("youtube.com", "youtu.be")) return "youtube";
  if (/(^|\.)google\.[a-z.]+$/.test(r)) return "google";
  if (tem("bing.com", "duckduckgo.com", "yahoo.com", "ecosia.org", "brave.com")) return "busca";
  return "outro";
}

// Conta quantas pessoas entraram no site (uma vez por página e por visita). Não guarda IP nem cookie: o servidor só conta visitantes do dia.
(() => {
  try {
    const p = location.pathname.replace(/^\/+/, "").replace(/\/index\.html$/, "/") || "inicio";
    const marca = `vt.visita.${p}`;
    if (sessionStorage.getItem(marca)) return;
    sessionStorage.setItem(marca, "1");
    // Na primeira página da visita, guarda de onde a pessoa veio (só um nome curto da lista, como "instagram") e conta a entrada no funil.
    let o = "";
    if (!sessionStorage.getItem("vt.origem")) {
      o = origemDaVisita(new URLSearchParams(location.search).get("utm_source"), document.referrer, location.hostname);
      sessionStorage.setItem("vt.origem", o);
    }
    const alvo = `${window.VENUS.api}/site/visita?p=${encodeURIComponent(p)}${o ? `&o=${encodeURIComponent(o)}` : ""}`;
    if (navigator.sendBeacon) navigator.sendBeacon(alvo, ""); else fetch(alvo, { method: "POST", keepalive: true, mode: "no-cors" });
  } catch { /* sem contador: o site funciona igual */ }
})();
