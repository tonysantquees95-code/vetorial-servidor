// "Veja funcionando" (página Suíte): o app de verdade, em modo demonstração (/demo/<app>/), dentro de um celular.
// Só aparecem os apps cuja demonstração foi montada na publicação.
(function () {
  "use strict";
  var secao = document.getElementById("ver"), fone = document.getElementById("ver-fone");
  if (!secao || !fone || !window.fetch) return;
  var botoes = Array.prototype.slice.call(document.querySelectorAll("#ver-apps button")), atual = null, quadro = null;
  function ajustar() {
    if (!quadro) return;
    var largura = fone.classList.contains("deitado") ? 844 : 390, k = fone.clientWidth / largura;
    if (!k) return;
    quadro.style.width = largura + "px"; quadro.style.height = Math.round(fone.clientHeight / k) + "px"; quadro.style.transform = "scale(" + k + ")";
  }
  function abrir(b) {
    if (atual === b) return;
    atual = b;
    botoes.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    var deitado = b.hasAttribute("data-deitado");
    fone.classList.toggle("deitado", deitado);
    document.getElementById("ver-dica").hidden = !deitado;
    quadro = document.createElement("iframe");
    quadro.title = b.textContent + " funcionando (demonstração)";
    quadro.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-modals");
    quadro.setAttribute("referrerpolicy", "no-referrer");
    quadro.src = "/demo/" + b.dataset.demo + "/";
    fone.textContent = ""; fone.appendChild(quadro); ajustar();
  }
  botoes.forEach(function (b) { b.addEventListener("click", function () { abrir(b); }); });
  Promise.all(botoes.map(function (b) {
    return fetch("/demo/" + b.dataset.demo + "/demo-shim.js", { method: "HEAD" }).then(function (r) { return r.ok; }, function () { return false; }).then(function (ok) { b.hidden = !ok; return ok; });
  })).then(function (r) {
    var primeiro = botoes[r.indexOf(true)];
    if (!primeiro) return;
    secao.hidden = false;
    window.addEventListener("resize", ajustar);
    // só carrega o app quando a pessoa chega perto da seção
    if (!window.IntersectionObserver) return abrir(primeiro);
    var o = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { o.disconnect(); if (!atual) abrir(primeiro); } }, { rootMargin: "200px" });
    o.observe(fone);
  });
})();
