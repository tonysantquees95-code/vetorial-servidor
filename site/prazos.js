/* Prazos das ofertas: mude SÓ aqui (as mesmas datas existem no servidor, em loja/lojas.js e loja/assinatura.js).
   Passado o prazo, some o que tem class="teste" ou class="promo", aparece o class="sem-teste"
   e os botões com data-sem-teste trocam de texto. */
(function () {
  /* uma data só: teste grátis e oferta de lançamento valem até o fim de 16/12/2026 */
  var FIM = Date.parse("2026-12-17T00:00:00-03:00");
  var P = window.PRAZOS = { teste: FIM, promo: FIM };
  function aplicar() {
    var agora = Date.now(), todos = function (s, f) { document.querySelectorAll(s).forEach(f); };
    if (agora >= P.teste) {
      todos(".teste", function (e) { e.hidden = true; });
      todos(".sem-teste", function (e) { e.hidden = false; });
      todos("[data-sem-teste]", function (e) { e.textContent = e.dataset.semTeste; });
      todos("#teste-novo", function (e) { e.hidden = true; });
    }
    if (agora >= P.promo) todos(".promo", function (e) { e.hidden = true; });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", aplicar); else aplicar();
})();
