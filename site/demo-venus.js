// Demonstração simulada da home: tudo roda no navegador, sem conta, sem IA e sem cobrança de verdade.
// Segue o que o app faz: responde com o catálogo e, para fechar o pagamento, passa a conversa para a loja.
(() => {
  const $ = (s) => document.querySelector(s);
  const caixa = $("#demo-conversa");
  if (!caixa) return;
  const R = [
    { id: "moda", rotulo: "Moda", loja: "Loja Exemplo Moda", img: "moda-1", produto: "Vestido Brisa", preco: 18990, extra: ["Entrega", 1200],
      p: ["Quais modelos você tem disponíveis?", "Quanto ficam 2 unidades com entrega?", "Quero fechar no Pix"],
      a: "Temos o Vestido Brisa disponível, um midi fluido em tom terracota 💜" },
    { id: "comida", rotulo: "Delivery", loja: "Pizzaria Exemplo", img: "comida-4", produto: "Pizza de pepperoni", preco: 5490, extra: ["Entrega", 800],
      p: ["O que tem no cardápio hoje?", "Quanto ficam 2 pizzas com entrega?", "Quero fechar no Pix"],
      a: "Hoje tem pizza de pepperoni, com queijo e molho da casa 🍕" },
    { id: "estetica", rotulo: "Estética", loja: "Estúdio Exemplo", img: "beleza-abertura", produto: "Limpeza de pele", preco: 12000, extra: ["Taxa de reserva", 0],
      p: ["Quais serviços vocês têm?", "Quanto ficam 2 sessões?", "Quero fechar no Pix"],
      a: "Temos limpeza de pele. Posso te passar os valores 💜" },
  ];
  const brl = (c) => "R$ " + (c / 100).toFixed(2).replace(".", ",");
  let ramo = R[0], vez = 0, espera;

  function no(tag, classe, texto) { const e = document.createElement(tag); if (classe) e.className = classe; if (texto) e.textContent = texto; return e; }
  function falar(classe, texto, ...filhos) { const m = no("div", "msg " + classe, texto); m.append(...filhos); caixa.append(m); caixa.scrollTop = caixa.scrollHeight; return m; }
  function cartao() {
    const c = no("div", "produto"), i = no("img"), t = no("div");
    i.src = `criar/img/${ramo.img}.webp`; i.alt = ""; t.append(no("b", "", ramo.produto), no("span", "", brl(ramo.preco)));
    c.append(i, t); return c;
  }
  function resumo() {
    const l = no("dl"), linha = (a, b, c) => l.append(no("dt", c, a), no("dd", c, b));
    linha(`2 × ${ramo.produto}`, brl(2 * ramo.preco));
    if (ramo.extra[1]) linha(ramo.extra[0], brl(ramo.extra[1]));
    linha("Total", brl(2 * ramo.preco + ramo.extra[1]), "total");
    return l;
  }
  const respostas = [
    () => [() => falar("", ramo.a, cartao())],
    () => [() => falar("", ramo.id === "estetica" ? "Duas sessões ficam assim:" : "Com a entrega de exemplo, fica assim:", resumo())],
    () => [
      () => { falar("", "Combinado! Vou chamar a equipe da loja para concluir o pagamento 💜", resumo()); falar("aviso", "A Valenial AI passou a conversa para a loja"); },
      () => falar("", "Equipe da loja: segue o Pix do pedido.", no("code", "", "PIX DE EXEMPLO · NÃO É UM CÓDIGO PAGÁVEL")),
    ],
  ];
  function perguntar(i, botao) {
    if (espera) return;
    botao.disabled = true;
    falar("cliente", ramo.p[i]);
    const passos = respostas[i](), minha = vez;
    const proximo = () => {
      const quem = i === 2 && passos.length === 1 ? "A loja" : "Valenial AI";
      const d = no("div", "digitando", `${quem} está digitando…`); caixa.append(d); caixa.scrollTop = caixa.scrollHeight; $("#demo-status").textContent = "digitando…";
      espera = setTimeout(() => {
        if (minha !== vez) return;
        d.remove(); passos.shift()(); $("#demo-status").textContent = "online";
        if (passos.length) proximo(); else espera = 0;
      }, 550);
    };
    proximo();
  }
  function abrir(r) {
    ramo = r; vez++; clearTimeout(espera); espera = 0;
    caixa.textContent = ""; $("#demo-loja").textContent = r.loja; $("#demo-status").textContent = "online";
    falar("aviso", "Conversa de demonstração. Toque numa pergunta.");
    $("#demo-perguntas").replaceChildren(...r.p.map((t, i) => { const b = no("button", "", t); b.type = "button"; b.addEventListener("click", () => perguntar(i, b)); return b; }));
    for (const b of $("#demo-ramos").children) b.setAttribute("aria-pressed", b.dataset.ramo === r.id);
  }
  for (const r of R) { const b = no("button", "", r.rotulo); b.type = "button"; b.dataset.ramo = r.id; b.addEventListener("click", () => abrir(r)); $("#demo-ramos").append(b); }
  $("#demo-zerar").addEventListener("click", () => abrir(ramo));
  abrir(R[0]);
})();
