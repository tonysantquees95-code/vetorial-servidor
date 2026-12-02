// Site publicado pelo criador da Valenial AI: categorias, rolagem, pedido e mensagem pronta para o WhatsApp.
// Nada é enviado a nenhum servidor: o pedido vai direto da pessoa para o WhatsApp da loja.
(() => {
  const b = document.body, site = document.querySelector(".site");
  if (!site) return;
  const itens = [...site.querySelectorAll(".item")];
  const pedido = new Map();
  const barra = document.getElementById("pedido");
  const zap = (texto) => { window.location.href = "https://wa.me/" + b.dataset.whats + "?text=" + encodeURIComponent(texto); };
  const valor = (t) => parseFloat(String(t).replace(/\./g, "").replace(",", ".")) || 0;
  const rotulos = new Map();
  function atualizar() {
    const n = [...pedido.values()].reduce((a, q) => a + q, 0);
    barra.hidden = !n;
    barra.textContent = (b.dataset.ramo === "beleza" ? "Pedir horário" : b.dataset.ramo === "servicos" ? "Pedir orçamento" : "Enviar pedido") + " (" + n + ")";
  }
  function somar(i) {
    const item = itens[i];
    if (!item) return;
    pedido.set(i, (pedido.get(i) || 0) + 1);
    const bt = item.querySelector(".add");
    if (!rotulos.has(i)) rotulos.set(i, bt.textContent);
    // rótulo curto, para o botão não crescer e estourar nas telas estreitas
    bt.textContent = pedido.get(i) + " ✓";
    bt.setAttribute("aria-label", rotulos.get(i) + ": " + pedido.get(i) + " no pedido");
    atualizar();
  }
  barra.addEventListener("click", () => {
    let total = 0;
    const linhas = [...pedido].map(([i, q]) => { const d = itens[i].dataset; total += q * valor(d.preco); return q + "x " + d.nome + " · R$ " + d.preco; });
    const ramo = b.dataset.ramo;
    const inicio = ramo === "beleza" ? "quero agendar:" : ramo === "servicos" ? "quero um orçamento para:" : "quero pedir:";
    zap("Olá, " + b.dataset.loja + ", " + inicio + "\n\n" + linhas.join("\n") + "\n\n" + (ramo === "servicos" ? "Valores iniciais, a confirmar." : "Total dos itens: R$ " + total.toFixed(2).replace(".", ",")));
  });
  site.addEventListener("click", (e) => {
    const bt = e.target.closest("button");
    if (!bt || bt.closest("form")) return;
    const d = bt.dataset;
    if (d.filtro !== undefined) {
      for (const c of site.querySelectorAll("[data-filtro]")) c.setAttribute("aria-pressed", String(c === bt));
      for (const it of itens) it.hidden = d.filtro !== "Tudo" && it.dataset.cat !== d.filtro;
    } else if (d.add !== undefined) {
      // o botão do destaque (fora do catálogo) aponta para o primeiro item
      somar(Number(d.add));
    } else if (d.ir) {
      const alvo = document.getElementById(d.ir);
      if (alvo) alvo.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    } else if (d.contato !== undefined) zap(b.dataset.saudacao);
  });
  const form = site.querySelector("form");
  if (form) form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = new FormData(form);
    zap("Olá, sou " + v.get("n") + ". Preciso de: " + v.get("s") + ". Pode me passar um orçamento?");
  });
})();
