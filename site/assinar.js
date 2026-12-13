(() => {
  const $ = (id) => document.getElementById(id);
  const A = window.VENUS;
  const Q = new URLSearchParams(location.search);
  const guardar = (t) => { try { sessionStorage.setItem("vid", t); } catch (e) { /* sem armazenamento */ } };
  const ler = () => { try { return sessionStorage.getItem("vid") || ""; } catch (e) { return ""; } };
  const apagar = () => { try { sessionStorage.removeItem("vid"); } catch (e) { /* sem armazenamento */ } };
  // o Vetorial ID devolve o login em #vid=…; tiramos da barra de endereço na hora
  const m = /[#&]vid=([^&]+)/.exec(location.hash);
  if (m) { guardar(decodeURIComponent(m[1])); history.replaceState(null, "", location.pathname + location.search); }

  const MOTIVOS = {
    teste_acabou: ["O seu teste grátis acabou", "Os 7 dias grátis terminaram, por isso o acesso está bloqueado. Assine para voltar a usar."],
    assinatura_vencida: ["A sua assinatura venceu", "O prazo da assinatura terminou, por isso o acesso está bloqueado. Assine de novo para voltar a usar."],
    sem_plano: ["Escolha um plano", "Esta conta ainda não tem um plano ativo, por isso o app está bloqueado. Assine para começar."],
  };
  const motivo = MOTIVOS[Q.get("motivo")] ? Q.get("motivo") : "teste_acabou";
  // quem veio do Vlop Clean precisa de um plano que inclua o Vlop Clean (o da Mayvis AI sozinha não libera)
  const doVindex = Q.get("app") === "vindex";
  const sufixo = doVindex ? "&app=vindex" : "";
  let pacote = doVindex ? "vindex" : "venus";
  const telas = ["carregando", "bloqueio", "pagar", "confirmando", "pago", "demora"];
  const ver = (qual) => telas.forEach((t) => { $(t).hidden = t !== qual; });
  const irLogin = (destino) => { location.href = A.entrar(destino); };
  const volta = () => new URL("assinar.html?pago=1", location.href).href;

  async function licenca(extra) {
    const r = await fetch(A.api + "/id/licenca" + (extra || ""), { headers: { authorization: "Bearer " + ler() } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || "Erro " + r.status), { status: r.status });
    return j;
  }
  const reais = (c) => "R$ " + (c % 100 ? (c / 100).toFixed(2).replace(".", ",") : String(c / 100));

  function bloqueio() {
    $("b-titulo").textContent = MOTIVOS[motivo][0];
    $("b-texto").textContent = MOTIVOS[motivo][1];
    ver("bloqueio");
  }
  function mostrarPlanos(l) {
    const preco = (chave) => ((l.pacotes || []).find((x) => x.chave === chave) || {}).precoCentavos;
    const anual = $("p-anual");
    const atualizarAnual = () => { if (anual) anual.hidden = pacote !== "venus"; };
    $("p-preco").textContent = "Escolha o plano (30 dias) e a forma de pagamento:";
    const caixa = $("p-planos");
    caixa.hidden = false;
    caixa.textContent = "";
    [["venus", "Mayvis AI"], ["venus_vindex", "Mayvis AI + Vlop Clean"], ["vindex", "Só o Vlop Clean"]].forEach(([chave, nome]) => {
      if (!preco(chave)) return;
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "as-plano";
      botao.dataset.pacote = chave;
      botao.setAttribute("aria-pressed", String(chave === pacote));
      botao.textContent = nome + " · " + reais(preco(chave));
      botao.addEventListener("click", () => {
        pacote = chave;
        caixa.querySelectorAll(".as-plano").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.pacote === pacote)));
        atualizarAnual();
      });
      caixa.appendChild(botao);
    });
    atualizarAnual();
  }
  async function pagar() {
    if (!ler()) return irLogin("assinar.html?etapa=pagar&motivo=" + motivo + sufixo);
    ver("carregando");
    try {
      const l = await licenca();
      mostrarPlanos(l);
      ver("pagar");
    } catch (e) { apagar(); irLogin("assinar.html?etapa=pagar&motivo=" + motivo + sufixo); }
  }
  document.querySelectorAll(".as-forma").forEach((b) => b.addEventListener("click", async () => {
    document.querySelectorAll(".as-forma").forEach((x) => { x.disabled = true; });
    $("p-msg").textContent = "Abrindo o pagamento…";
    try {
      const r = await licenca(`?gerar=1&gateway=${b.dataset.gateway}&forma=${b.dataset.forma}&pacote=${pacote}&retorno=${encodeURIComponent(volta())}`);
      if (!r.cobranca || !r.cobranca.url) throw new Error("Não consegui abrir o pagamento.");
      location.href = r.cobranca.url;
    } catch (e) {
      $("p-msg").textContent = e.message || "Não consegui abrir o pagamento. Tente de novo.";
      document.querySelectorAll(".as-forma").forEach((x) => { x.disabled = false; });
    }
  }));

  // depois de pagar: confere no servidor (o aviso do Mercado Pago/InfinitePay chega em segundos)
  async function confirmar(tentativa = 0) {
    ver("confirmando");
    if (!ler()) return ver("demora");
    try {
      const l = await licenca();
      if (!l.emTeste && l.diasPagosRestantes > 0) return ver("pago");
    } catch (e) { return ver("demora"); }
    if (tentativa >= 30) return ver("demora");
    setTimeout(() => confirmar(tentativa + 1), 3000);
  }
  const loginDeNovo = () => { apagar(); irLogin("conta.html"); };

  $("b-assinar").addEventListener("click", pagar);
  $("b-sair").addEventListener("click", () => { apagar(); location.href = "index.html"; });
  $("p-voltar").addEventListener("click", bloqueio);
  $("o-login").addEventListener("click", loginDeNovo);
  $("d-login").addEventListener("click", loginDeNovo);
  $("d-tentar").addEventListener("click", () => confirmar());

  if (Q.get("pago")) confirmar();
  else if (Q.get("etapa") === "pagar") pagar();
  else bloqueio();
})();
