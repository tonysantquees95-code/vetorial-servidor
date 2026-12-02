/* Modo claro/escuro de todo o site: segue o aparelho até a pessoa escolher; a escolha vale em todas as páginas. */
(function () {
  var CH = "vt-tema", R = document.documentElement, mq = matchMedia("(prefers-color-scheme: dark)");
  function guardado() { try { var v = localStorage.getItem(CH); return v === "claro" || v === "escuro" ? v : ""; } catch (e) { return ""; } }
  function atual() { return guardado() || (mq.matches ? "escuro" : "claro"); }
  function aplicar() {
    var t = atual(); R.dataset.tema = t; R.style.colorScheme = t === "escuro" ? "dark" : "light";
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === "escuro" ? "#0f0a1c" : "#fbf9fe";
    document.querySelectorAll(".tema-bt").forEach(function (b) { var e = t === "escuro"; b.setAttribute("aria-pressed", e ? "true" : "false"); b.setAttribute("aria-label", e ? "Trocar para o modo claro" : "Trocar para o modo escuro"); b.title = e ? "Modo claro" : "Modo escuro"; b.firstChild.textContent = e ? "\u2600" : "\u263E"; });
    window.dispatchEvent(new Event("vt-tema"));
  }
  aplicar();
  mq.addEventListener && mq.addEventListener("change", function () { if (!guardado()) aplicar(); });
  window.addEventListener("storage", function (e) { if (e.key === CH) aplicar(); });
  function botao() {
    var b = document.createElement("button"); b.type = "button"; b.className = "tema-bt"; b.appendChild(document.createElement("span"));
    b.addEventListener("click", function () { try { localStorage.setItem(CH, atual() === "escuro" ? "claro" : "escuro"); } catch (e) {} aplicar(); });
    return b;
  }
  document.addEventListener("DOMContentLoaded", function () {
    var topo = document.querySelector(".topo .vidro") || document.querySelector(".topo .wrap nav"), b = botao();
    if (topo) topo.appendChild(b); else { b.classList.add("solto"); document.body.appendChild(b); }
    aplicar();
  });
})();
