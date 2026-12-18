import { M, textosDe } from "../site/criar/modelos.mjs";
import { paginaDoSite } from "../servidor/src/criador/pagina.js";
// Telas do site que o teste visual visita: [nome, página, passos].
const ESPERA = (p) => p.waitForTimeout(350);
const pagina = (nome, arq) => [nome, arq, async (p) => { await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel"))); }];

// Escala Inteligente: o servidor é simulado.
async function escalaCom(p, chave, respostas, comGuia) {
  await p.route("**/escala-api/**", (rota) => rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(respostas[new URL(rota.request().url()).pathname] || { versao: 1, ok: true }) }));
  await p.evaluate(([k, guia]) => { localStorage.setItem(k, "token-de-teste"); if (!guia) { localStorage.setItem("escala.tour", "1"); localStorage.setItem("escala.guia.coord", "1"); localStorage.setItem("escala.guia.colab", "1"); } }, [chave, comGuia]);
  await p.reload();
}
const diasSeguidos = (de, ate) => { const r = []; for (const d = new Date(de); d <= ate; d.setUTCDate(d.getUTCDate() + 1)) r.push(`${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`); return r; };
const csvDe = (dias, nomes) => [["Nome", "Turno", ...dias].join(";"), ...nomes.map((n) => n + ";".repeat(dias.length))].join("\n");
const EQUIPE = ["Ana Maria de Souza Albuquerque;M", "Bruno;M", "Carla;M", "Diego;I", "Elisa;T", "Fábio;T", "Gabi;T", "Hugo;N", "Íris;N", "João;N"];
async function importarEquipe(p, dias, nomes = EQUIPE) {
  await p.locator('[data-comeco="importar"]').click();
  await p.fill("#csv", csvDe(dias, nomes));
  await p.locator('[data-act="read"]').click();
  await p.locator('[data-act="use"]').click();
  await p.locator('nav [data-tab="Escala"]').waitFor({ state: "attached" });
}
const mesPassado = () => { const h = new Date(); return diasSeguidos(new Date(Date.UTC(h.getFullYear(), h.getMonth() - 1, 1)), new Date(Date.UTC(h.getFullYear(), h.getMonth(), 0))); };
async function escalaComoCoordenador(p, comGuia, vazia) {
  await escalaCom(p, "escala.coord", { "/escala-api/coordenador": { codigo: "abc123", nome: "Coordenadora de nome bem comprido", versao: 0, dados: null, acessos: [{ emp: "e0", login: "ana.com.um.login.comprido", provisoria: 1 }] } }, comGuia);
  if (comGuia || vazia) return;
  await importarEquipe(p, mesPassado());
}
async function escalaComoColaborador(p, comGuia) {
  const hoje = new Date(), dia = (n) => { const d = new Date(hoje); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const pessoas = ["Ana Maria de Souza Albuquerque", "Bruno", "Carla", "Diego"].map((nome, i) => ({ id: `e${i}`, nome, g: "M" }));
  const dias = Object.fromEntries(Array.from({ length: 20 }, (_, k) => [dia(k), { e0: k % 6 ? "07:00-16:24" : "X", e1: "15:00-00:24", e2: "23:00-07:40" }]));
  await escalaCom(p, "escala.colab", { "/escala-api/minha": { voce: "e0", escala: { feita: "Chefe", liberada: "Chefe", corte: 16, pessoas, dias } } }, comGuia);
  await p.locator('nav [data-modo="dia"]').waitFor();
}
// Criador de sites: o servidor é simulado (a internet de verdade fica bloqueada no teste visual).
const API_CRIADOR = "**/criador/**"; // config.js usa a própria origem: intercepta em qualquer endereço
async function criador(p, { projeto = null, situacao = {}, publicado = false, antigos = null } = {}) {
  const resumo = (pj) => ({ antigos, projeto: pj, publicado, link: publicado ? "https://venus-servidor.exemplo/m/pizza-da-ana-com-um-nome-bem-comprido" : null, mudancasPendentes: false, conta: { email: "ana.com.um.email.comprido@exemplo.com", nome: "Ana" }, fotos: {}, situacao: { entrouNaVenus: false, venus: true, noAr: publicado, pausado: false, apagaEm: null, ...situacao } });
  let salvo = projeto;
  await p.route(API_CRIADOR, (rota) => {
    const q = rota.request();
    if (!q.url().includes("/criador/")) return rota.abort();
    if (q.method() === "PUT") salvo = q.postDataJSON().projeto;
    rota.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT" }, contentType: "application/json", body: JSON.stringify(resumo(salvo)) });
  });
  const base = new URL(p.url()).origin;
  await p.goto("about:blank");
  await p.goto(`${base}/criar/#vid=token-de-teste`);
  await p.waitForFunction(() => /salvo|Você entrou/.test(document.querySelector("#estado")?.textContent || ""), null, { timeout: 8000 });
  await p.waitForTimeout(300);
}
const fotosCarregadas = async (p) => {
  await p.waitForTimeout(500);
  const ruins = await p.evaluate(() => [...document.querySelector("#tela").shadowRoot.querySelectorAll("img")].filter((i) => i.getBoundingClientRect().top < innerHeight && i.loading !== "lazy" && i.complete && !i.naturalWidth).map((i) => i.src));
  if (ruins.length) throw new Error(`foto da prévia não carregou: ${ruins[0]}`);
};
const proximo = async (p, vezes = 1) => { for (let i = 0; i < vezes; i++) { await p.locator("[data-seguir]").click(); await p.waitForTimeout(150); } };
async function projetoDeTeste(modelo) {
  return { modelo, nome: "Pizzaria da Ana", zap: "(51) 99999-8888", t: textosDe(modelo), itens: M[modelo].itens, capa: "foto", minhaCapa: "", cor: "orig", fonte: "Original", menu: "Original", sup: "Original", cantos: "Original", botao: "Original", logo: { marca: "p:0", enviado: "", mi: "Loja", mf: "0", fundoL: "Degradê", ml: "Ícone e letras", me: "Forte", letras: "", mc1: "#f4a6e0", mc2: "#8b7bff", mc3: "#111016" } };
}
const noFim = async (p, modelo, extra) => { await criador(p, { projeto: await projetoDeTeste(modelo), ...extra }); await fotosCarregadas(p); };
const CRIADOR = [
  ["criar-inicio", "criar/", async (p) => { await p.waitForTimeout(600); await fotosCarregadas(p); if (!/R\$ 49,90/.test(await p.locator("#opcoes").innerText())) throw new Error("o aviso inicial precisa dizer o preço"); }],
  ["criar-conta", "criar/", async (p) => { await proximo(p); if (!/Entrar com Vetorial ID/.test(await p.locator("#rodape").innerText())) throw new Error("falta o botão de entrar"); }],
  ["criar-modelo", "criar/", async (p) => { await criador(p); await p.locator('[data-k="k"][data-v="moda"]').click(); await fotosCarregadas(p); }],
  ["criar-identificacao", "criar/", async (p) => { await criador(p); await p.getByText("Identificação de quem vende").click(); await p.locator('[data-ident="nome"]').fill("Ana de Souza Exemplo"); await p.locator('[data-ident="doc"]').fill("529.982.247-24"); if (!/Confira o CPF/.test(await p.locator("#doc-aviso").innerText())) throw new Error("documento errado precisa avisar"); await p.locator('[data-ident="doc"]').fill("529.982.247-25"); await p.locator('[data-ident="endereco"]').fill("Rua de Exemplo, 100, bairro Centro, Porto Alegre, RS"); await p.locator('[data-ident="contato"]').fill("contato.de.exemplo.bem.comprido@exemplo.com"); const t = await p.evaluate(() => document.querySelector("#tela").shadowRoot.querySelector(".ident")?.textContent || ""); if (!/CPF 529\.982\.247-25/.test(t)) throw new Error("a identificação não apareceu na prévia"); await p.locator("#doc-aviso").scrollIntoViewIfNeeded(); }],
  ["criar-textos", "criar/", async (p) => { await criador(p); await proximo(p); await fotosCarregadas(p); }],
  ["criar-catalogo", "criar/", async (p) => { await criador(p); await proximo(p, 2); }],
  ["criar-logo", "criar/", async (p) => { await criador(p); await proximo(p, 3); await p.locator('[data-k="aba"][data-v="Criar o meu"]').click(); }],
  ["criar-visual", "criar/", async (p) => { await criador(p); await proximo(p, 4); await p.locator('[data-k="cor"][data-v="5"]').click(); }],
  ["criar-falta-venus", "criar/", async (p) => { await noFim(p, "comida"); if (!/Conhecer a Mayvis AI/.test(await p.locator("#rodape").innerText())) throw new Error("sem entrar na Mayvis AI não aparece publicar"); }],
  ["criar-apresentacao", "criar/", async (p) => { await noFim(p, "beleza"); await proximo(p); await p.locator("[data-pularcena]").click(); await p.locator("[data-jaentrei]").waitFor(); }],
  ["criar-publicar", "criar/", async (p) => { await noFim(p, "servicos", { situacao: { entrouNaVenus: true } }); await proximo(p); if (!/Marque que você conferiu/.test(await p.locator("#recado").innerText())) throw new Error("publicar sem conferir precisa avisar"); }],
  ["criar-no-ar", "criar/", async (p) => { await noFim(p, "loja", { publicado: true, situacao: { entrouNaVenus: true } }); await p.locator("[data-tirardoar]").click(); }],
  ["criar-no-app", "criar/", async (p) => {
    await criador(p, { antigos: { meuSite: true, vitrine: true }, situacao: { entrouNaVenus: true } });
    const base = new URL(p.url()).origin;
    await p.goto("about:blank"); await p.goto(`${base}/criar/#t=token-do-app&l=abcdef123456`);
    await p.locator("[data-antigo]").first().waitFor({ timeout: 8000 });
    if (await p.evaluate(() => location.hash)) throw new Error("o token ficou no endereço");
    await p.locator('[data-antigo="vitrine"]').scrollIntoViewIfNeeded(); await fotosCarregadas(p);
  }],
  ["criar-pausado", "criar/", async (p) => { await noFim(p, "moda", { publicado: true, situacao: { entrouNaVenus: true, venus: false, noAr: false, pausado: true, apagaEm: 1803000000000 } }); }],
  ...["comida", "moda", "beleza", "servicos", "loja"].map((modelo) => [`site-publicado-${modelo}`, "criar/", async (p) => {
    const pj = await projetoDeTeste(modelo);
    const r = paginaDoSite(pj, { slug: "pizzaria-da-ana", whats: "5551999998888" });
    const html = await r.text();
    const base = new URL(p.url()).origin;
    await p.route(`${base}/m/pizzaria-da-ana`, (rota) => rota.fulfill({ status: 200, headers: Object.fromEntries(r.headers), body: html }));
    await p.goto(`${base}/m/pizzaria-da-ana`);
    await p.waitForTimeout(700);
    await p.locator(".item .add").first().click();
    await p.locator("#pedido").waitFor({ state: "visible", timeout: 3000 });
    if ((await p.locator(".chips [data-filtro]").count()) > 1) {
      await p.locator(".chips [data-filtro]").nth(1).click();
      if (!(await p.locator(".item[hidden]").count())) throw new Error("o filtro de categorias não escondeu nada");
    }
    await p.evaluate(() => scrollTo(0, 0));
  }]),
];

export default {
  porta: 4191,
  cenarios: [
    ["home", "", async () => {}],
    ...CRIADOR,
    ["rodape-legal", "", async (p) => {
      for (const [href, txt] of [["privacidade.html", "Privacidade"], ["termos.html", "Termos e reembolso"], ["mailto:vetorialtech.dev@gmail.com", "vetorialtech.dev@gmail.com"]]) {
        if ((await p.locator(`footer a[href="${href}"]`).count()) < 1) throw new Error(`o rodapé deveria ter o link ${txt}`);
      }
      await p.locator("footer").scrollIntoViewIfNeeded();
    }],
    ["voxix-sem-em-breve", "gaming.html", async (p) => {
      if (/em breve/i.test(await p.locator("body").innerText())) throw new Error("o Voxix não é mais 'em breve': tire o aviso");
    }],
    ["aprender-videos", "aprender.html", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel")));
      if ((await p.locator(".ap-video video").count()) !== 2) throw new Error("a página Aprender deveria ter 2 vídeos");
      if ((await p.locator(".ap-trilha li").count()) !== 6) throw new Error("a trilha deveria ter 6 passos");
      await p.locator("#videos").scrollIntoViewIfNeeded();
    }],
    ["home-prova", "", async (p) => {
      if ((await p.locator(".prova").first().locator("li").count()) !== 4) throw new Error("a faixa de provas da home deveria ter 4 itens");
      await p.locator(".prova").first().scrollIntoViewIfNeeded();
    }],
    ["home-criar", "", async (p) => {
      if ((await p.locator("#criar-agora").getAttribute("href")) !== "criar/") throw new Error("o botão de criar o site não leva ao criador");
      await p.locator('#ramos button').nth(3).click(); await p.waitForTimeout(700);
      if (!(await p.evaluate(() => document.getElementById("m-img").naturalWidth > 0))) throw new Error("a foto do modelo não carregou");
      await p.locator("#criar").scrollIntoViewIfNeeded();
    }],
    ["home-suite-gaming", "suite.html", async (p) => {
      await p.locator('[data-area="gaming"]').click(); await p.waitForTimeout(700);
      // O menu do topo também tem esses links (fechados, ficam invisíveis): conferir só dentro da suíte.
      if ((await p.locator('#suite a[href="royalhub.html"]:visible').count()) === 0 || (await p.locator('#suite a[href="vyntenial.html"]:visible').count()) > 0) throw new Error("a área Gaming não trocou");
      await p.locator("#suite").scrollIntoViewIfNeeded();
    }],
    ["home-precos", "", async (p) => {
      await p.locator("#preco").scrollIntoViewIfNeeded(); await p.waitForTimeout(700);
      for (const k of ["venus_vindex", "venus", "vindex"]) if (!/conta\.html%3Fpacote%3D/.test((await p.locator(`a[data-conta="${k}"]`).getAttribute("href")) || "")) throw new Error("o plano não leva à conta: " + k);
    }],
    ["home-demo", "", async (p) => {
      for (const ramo of ["comida", "estetica", "moda"]) {
        await p.locator(`[data-ramo="${ramo}"]`).click();
        for (let i = 0; i < 3; i++) {
          await p.locator("#demo-perguntas button").nth(i).click();
          await p.waitForFunction(() => document.querySelector("#demo-status").textContent === "online" && !document.querySelector(".digitando"), null, { timeout: 5000 });
        }
        const t = await p.locator("#demo-conversa").innerText();
        if (!/NÃO É UM CÓDIGO PAGÁVEL/.test(t) || !/equipe da loja/.test(t)) throw new Error("a demonstração não chegou ao Pix de exemplo pela loja: " + ramo);
      }
      await p.locator("#demo-zerar").click();
      await p.locator("#demo-perguntas button").first().click();
      await p.locator(".digitando").waitFor({ state: "visible", timeout: 1000 });
      await p.locator(".digitando").waitFor({ state: "detached", timeout: 3000 });
      for (const id of ["#demo-zerar", "#demo-testar"]) {
        await p.locator(id).evaluate((e) => e.scrollIntoView({ block: "end" })); await p.waitForTimeout(500);
        if (!(await p.locator(id).evaluate((e) => { const r = e.getBoundingClientRect(); return [2, r.width / 2, r.width - 2].every((x) => e.contains(document.elementFromPoint(r.left + x, r.top + r.height / 2))); }))) throw new Error(id + " está coberto");
      }
      await p.locator(".fone").scrollIntoViewIfNeeded();
    }],
    ["home-modelos", "", async (p) => {
      for (let i = 0; i < 5; i++) { await p.locator("#ramos button").nth(i).click(); if ((await p.locator("#m-catalogo li").count()) !== 2 || !/R\$ \d/.test(await p.locator("#m-catalogo").innerText())) throw new Error("o modelo deveria mostrar 2 itens com preço"); }
      await p.locator("#m-catalogo").scrollIntoViewIfNeeded();
    }],
    ["suite", "suite.html", async (p) => {
      for (const h of ["vyntenial.html", "vlop-clean.html", "15-browser.html#pro", "pdf/"]) if ((await p.locator(`main a[href="${h}"]`).count()) < 1) throw new Error("falta na suíte: " + h);
    }],
    ["home-link-antigo", "#gratis", async (p) => { await p.waitForURL(/suite\.html#gratis/, { timeout: 4000 }); }],
    ["home-sem-baixar", "", async (p) => {
      // a home não tem mais a janela de baixar: abre a Mayvis AI na web (o APK Android só vai ao administrador)
      if (await p.locator("[data-abrir-baixar]").count()) throw new Error("a home ainda tem botão de baixar");
      if (await p.locator("#dl-android").count()) throw new Error("o APK Android da Mayvis AI não é mais oferecido");
      if (!(await p.locator('.fim a[href="app/"]').count())) throw new Error("falta o botão Abrir a Mayvis AI");
    }],
    ["home-sem-vitrine", "", async (p) => {
      if ((await p.locator('a[href^="vitrine"]').count()) || /Vitrine/.test(await p.locator("body").innerText())) throw new Error("a home ainda cita a Mayvis Vitrine");
    }],
    ["voxix-espera-erro", "voxix.html", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")));
      await p.locator("#espera").scrollIntoViewIfNeeded();
      await p.fill("#espera-email", "isso-nao-e-email"); await p.click("#form-espera button");
      await ESPERA(p);
      if (!/não parece certo/.test(await p.locator("#espera-msg").innerText())) throw new Error("e-mail errado não mostrou o aviso");
    }],
    ["voxix-espera-ok", "voxix.html", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")));
      let enviado = null;
      await p.route("**/voxix/espera", async (r) => {
        if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" } });
        enviado = JSON.parse(r.request().postData() || "{}");
        return r.fulfill({ status: 201, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"ok":true}' });
      });
      await p.locator("#espera").scrollIntoViewIfNeeded();
      await p.fill("#espera-email", "pessoa@exemplo.com"); await p.click("#form-espera button");
      await ESPERA(p);
      if (!/Pronto/.test(await p.locator("#espera-msg").innerText())) throw new Error("o aviso de sucesso não apareceu");
      if (!enviado || enviado.email !== "pessoa@exemplo.com" || enviado.site !== "") throw new Error("o pedido saiu errado");
    }],
    ["ferramentas-qr", "vitrine/#ferramentas", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")));
      let pedido = "";
      await p.route("**/ferramentas/qr**", async (r) => {
        pedido = r.request().url();
        return r.fulfill({ status: 200, contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" }, body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29"><rect width="29" height="29" fill="#fff"/><path d="M4,4h7v7h-7z M18,4h7v7h-7z M4,18h7v7h-7z" fill="#000"/></svg>' });
      });
      await p.click("#aba-qr");
      if (!(await p.locator("#painel-qr").isVisible())) throw new Error("a aba do QR code não abriu");
      await p.fill("#fr-q-url", "minhaloja.com.br"); await p.waitForTimeout(900);
      if (!(await p.locator("#fr-qr-img").isVisible())) throw new Error("a prévia do QR code não apareceu");
      if (await p.locator("#fr-baixar-png").isDisabled()) throw new Error("o botão de baixar ficou desligado");
      if (!pedido.includes(encodeURIComponent("https://minhaloja.com.br"))) throw new Error("o QR foi pedido com o endereço errado: " + pedido);
      await p.click('label.fr-op:has(input[value="whats"])'); await p.fill("#fr-q-fone", "(51) 99999-8888"); await p.waitForTimeout(900);
      if (!decodeURIComponent(pedido).includes("https://wa.me/5551999998888")) throw new Error("o QR do WhatsApp saiu errado: " + pedido);
    }],
    ["ferramentas-pede-id", "vitrine/#ferramentas", async (p) => {
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); try { localStorage.clear(); } catch {} });
      await p.fill("#fr-destino", "minhaloja.com.br/promocao"); await p.click("#fr-encurtar"); await ESPERA(p);
      if (!(await p.locator("#fr-janela").isVisible())) throw new Error("sem login, a janela do Vetorial ID não apareceu");
      if (!(await p.locator("#fr-j-entrar").isVisible())) throw new Error("o botão de entrar não está visível");
      await p.keyboard.press("Escape"); await ESPERA(p);
      if (await p.locator("#fr-janela").isVisible()) throw new Error("Esc não fechou a janela");
    }],
    ["panfleto-pede-id", "vitrine/#ferramentas", async (p) => {
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); try { localStorage.clear(); } catch {} });
      await p.click("#aba-panfleto");
      if (!(await p.locator("#painel-panfleto").isVisible())) throw new Error("a aba do panfleto não abriu");
      await p.fill("#fr-pf-loja", "Loja da Ana"); await p.fill("#fr-pf-titulo", "Semana do Cliente com descontos de verdade em toda a loja"); await p.fill("#fr-pf-por", "49,90"); await p.fill("#fr-pf-de", "79,90");
      await p.fill("#fr-pf-whats", "(51) 99999-8888"); await p.fill("#fr-pf-insta", "lojadaana"); await p.waitForTimeout(400);
      if (await p.locator("#fr-pf-baixar").isVisible()) throw new Error("os botões de baixar apareceram antes de gerar");
      await p.click("#fr-pf-gerar"); await ESPERA(p);
      if (!(await p.locator("#fr-janela").isVisible())) throw new Error("sem login, a janela do Vetorial ID não apareceu ao gerar");
      if (!/panfleto/i.test(await p.locator("#fr-j-texto").innerText())) throw new Error("a janela não explica que é para o panfleto");
    }],
    ...["promo", "lanc", "simples"].flatMap((modelo) => ["a4", "quadrado"].map((formato) => [`panfleto-${modelo}-${formato}`, "vitrine/#ferramentas", async (p) => {
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); localStorage.setItem("ferramentas.token", "token-de-teste"); });
      let uso = 0;
      await p.route("**/panfleto/uso", async (r) => {
        const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
        const m = r.request().method();
        if (m === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
        if (m === "POST") uso++;
        return r.fulfill({ status: 200, contentType: "application/json", headers: cab, body: JSON.stringify({ ok: true, ilimitado: false, limite: 2, usados: uso, restantes: 2 - uso }) });
      });
      await p.route("**/ferramentas/qr**", async (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" }, body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29"><rect width="29" height="29" fill="#fff"/><path d="M4,4h7v7h-7z M18,4h7v7h-7z M4,18h7v7h-7z" fill="#000"/></svg>' }));
      await p.click("#aba-panfleto");
      await p.click(`label.fr-op:has(input[value="${modelo}"])`); await p.click(`label.fr-op:has(input[value="${formato}"])`);
      await p.fill("#fr-pf-loja", "Loja da Ana"); await p.fill("#fr-pf-titulo", "Semana do Cliente"); await p.fill("#fr-pf-desc", "Todos os produtos com frete grátis para Porto Alegre.");
      await p.fill("#fr-pf-por", "49,90"); await p.fill("#fr-pf-de", "79,90"); await p.fill("#fr-pf-whats", "(51) 99999-8888"); await p.fill("#fr-pf-insta", "lojadaana"); await p.fill("#fr-pf-valid", "Até 30/11 ou enquanto durar o estoque");
      await p.waitForTimeout(900);
      await p.click("#fr-pf-gerar"); await ESPERA(p);
      if (uso !== 1) throw new Error("o uso do panfleto não foi contado uma vez");
      if (!(await p.locator("#fr-pf-baixar").isVisible())) throw new Error("os botões de baixar não apareceram depois de gerar");
      const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), p.click("#fr-pf-pdf")]);
      if (!/^panfleto-.*\.pdf$/.test(dl.suggestedFilename())) throw new Error("nome do PDF estranho: " + dl.suggestedFilename());
      const [dl2] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), p.click("#fr-pf-png")]);
      if (!/\.png$/.test(dl2.suggestedFilename())) throw new Error("nome da imagem estranho: " + dl2.suggestedFilename());
      if (uso !== 1) throw new Error("baixar de novo não deveria gastar outro panfleto");
      await p.locator("#painel-panfleto").scrollIntoViewIfNeeded();
    }])),
    ...[["logo-vitrine", false], ["logo-bloqueado", true], ["logo-criar", false]].map(([nome, bloqueado]) => [nome, "vitrine/#ferramentas", async (p) => {
      const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
      const cats = ["moderno", "elegante", "classico", "divertido", "forte", "natural", "luxo", "minimalista"].map((id) => ({ id, nome: id[0].toUpperCase() + id.slice(1) }));
      const modelos = cats.flatMap((c) => [1, 2, 3, 4, 5, 6].map((n) => ({ id: `${c.id}-${n}`, nome: `${c.nome} ${n}`, categoria: c.id, gratis: n === 1 || (c.id === "elegante" && n === 2) })));
      const svg = (cor) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360" width="360" height="360"><rect width="360" height="360" rx="34" fill="${cor}"/><circle cx="180" cy="130" r="70" fill="#fff" fill-opacity=".3"/><text x="180" y="260" text-anchor="middle" font-size="46" font-weight="800" fill="#fff">Logo</text></svg>`;
      let criou = 0, corpoPost = null;
      await p.route(/\/ferramentas\/logo/, async (r) => {
        const u = new URL(r.request().url()), m = r.request().method();
        if (m === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
        if (u.pathname.endsWith("/modelos")) return r.fulfill({ status: 200, contentType: "application/json", headers: cab, body: JSON.stringify({ limite: 2, categorias: cats, modelos }) });
        if (u.pathname.endsWith("/previa")) return r.fulfill({ status: 200, contentType: "image/svg+xml", headers: cab, body: svg(["#c2185b", "#1d4ed8", "#15803d", "#c2410c", "#6d4aff", "#0e9f8e"][u.searchParams.get("modelo").length % 6]) });
        if (u.pathname.endsWith("/situacao")) return r.fulfill({ status: 200, contentType: "application/json", headers: cab, body: JSON.stringify({ ilimitado: false, assinante: false, limite: 2, usados: criou, restantes: 2 - criou }) });
        criou++; corpoPost = JSON.parse(r.request().postData() || "{}");
        return r.fulfill({ status: 200, contentType: "application/json", headers: cab, body: JSON.stringify({ ok: true, ilimitado: false, assinante: false, limite: 2, usados: criou, restantes: 2 - criou, svg: svg("#c2185b") }) });
      });
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); try { localStorage.clear(); } catch {} });
      if (nome === "logo-criar") await p.evaluate(() => localStorage.setItem("ferramentas.token", "token-de-teste"));
      await p.click("#aba-logo");
      await p.waitForSelector(".fr-lg-modelo");
      const total = await p.locator(".fr-lg-modelo").count();
      if (total !== 48) throw new Error("a vitrine deveria mostrar 48 modelos e mostrou " + total);
      if ((await p.locator(".fr-lg-selo.tranca").count()) !== 39) throw new Error("deveria haver 39 modelos bloqueados à mostra (mock)");
      await p.fill("#fr-lg-nome", "Loja da Ana"); await p.fill("#fr-lg-sub", "Moda e presentes");
      await p.click('#fr-lg-cats button:has-text("Só os grátis")');
      if ((await p.locator(".fr-lg-modelo").count()) !== 9) throw new Error("o filtro de grátis deveria mostrar só os livres (mock: 9)");
      await p.click('#fr-lg-cats button:has-text("Todos")');
      if (bloqueado) {
        await p.click('.fr-lg-modelo[aria-label^="Luxo 3,"]'); await ESPERA(p);
        if (!(await p.locator("#fr-lg-convite").isVisible())) throw new Error("o convite da assinatura não apareceu no modelo bloqueado");
        if ((await p.locator('.fr-lg-modelo[aria-pressed="true"]').count()) !== 1) throw new Error("o modelo escolhido não ficou marcado");
        await p.click("#fr-lg-criar"); await ESPERA(p);
        if (criou) throw new Error("modelo bloqueado não deveria tentar criar sem assinatura");
        await p.locator("#fr-lg-convite").scrollIntoViewIfNeeded();
      } else if (nome === "logo-criar") {
        await p.click('.fr-lg-modelo[aria-label^="Moderno 1,"]'); await p.click("#fr-lg-criar"); await ESPERA(p);
        if (criou !== 1 || !corpoPost || corpoPost.modelo !== "moderno-1" || corpoPost.nome !== "Loja da Ana" || corpoPost.subtitulo !== "Moda e presentes") throw new Error("o pedido de criação saiu errado");
        if (!(await p.locator("#fr-lg-pronto").isVisible())) throw new Error("o logo pronto não apareceu");
        const [d1] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), p.click("#fr-lg-svg")]);
        if (!/^logo-loja-da-ana\.svg$/.test(d1.suggestedFilename())) throw new Error("nome do SVG estranho: " + d1.suggestedFilename());
        const [d2] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), p.click("#fr-lg-png")]);
        if (!/\.png$/.test(d2.suggestedFilename())) throw new Error("nome do PNG estranho: " + d2.suggestedFilename());
        if (criou !== 1) throw new Error("baixar não deveria gastar outro logo");
        await p.locator("#fr-lg-pronto").scrollIntoViewIfNeeded();
      } else {
        await p.click('.fr-lg-modelo[aria-label^="Moderno 1,"]'); await p.click("#fr-lg-criar"); await ESPERA(p);
        if (!(await p.locator("#fr-janela").isVisible())) throw new Error("sem login, a janela do Vetorial ID não apareceu ao criar o logo");
        if (!/logo/i.test(await p.locator("#fr-j-texto").innerText())) throw new Error("a janela não explica que é para o logo");
        await p.keyboard.press("Escape");
        await p.locator("#fr-lg-grade").scrollIntoViewIfNeeded();
      }
    }]),
    ["logo-editor", "vitrine/#ferramentas", async (p) => {
      const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
      const cats = ["moderno", "elegante"].map((id) => ({ id, nome: id[0].toUpperCase() + id.slice(1) }));
      const modelos = cats.flatMap((c) => [1, 2].map((n) => ({ id: `${c.id}-${n}`, nome: `${c.nome} ${n}`, categoria: c.id, gratis: n === 1 })));
      const svg = (cor) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 168" width="520" height="168"><rect width="520" height="168" rx="26" fill="${cor}"/><text x="260" y="98" text-anchor="middle" font-size="44" fill="#fff">Loja da Ana</text></svg>`;
      const traco = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g fill="none" stroke="#222" stroke-width="3.2" stroke-linecap="round">${d}</g></svg>`;
      const opcoes = { fontes: ["moderna", "elegante", "classica", "maquina", "garamond", "geometrica", "divertida", "condensada"].map((id) => ({ id, nome: id[0].toUpperCase() + id.slice(1), familia: "Arial, sans-serif", peso: 700, estilo: "normal" })), layouts: [["horizontal", "Lado a lado"], ["vertical", "Empilhado"], ["selo", "Selo redondo"], ["tipografico", "Só o nome"]].map(([id, nome]) => ({ id, nome })), paletas: [["rose", "Rosé", "#FFF1F5", "#C2185B"], ["ouro", "Preto e dourado", "#121212", "#D4AF37"], ["salvia", "Verde sálvia", "#F3F7F2", "#3E6B4F"]].map(([id, nome, fundo, principal]) => ({ id, nome, fundo, principal, apoio: principal, texto: "#222222" })), simbolos: [["estrela", "Estrela", "estrela destaque"], ["pizza", "Pizza", "pizza pizzaria comida"], ["tesoura", "Tesoura", "tesoura corte cabelo"], ["casa", "Casa", "casa imóvel"]].map(([id, nome, palavras]) => ({ id, nome, palavras, svg: traco('<circle cx="32" cy="32" r="20"/>') })), limite: 2 };
      let criou = 0, corpoPost = null, ultimaPrevia = null;
      await p.route(/\/ferramentas\/logo/, async (r) => {
        const u = new URL(r.request().url()), m = r.request().method();
        const j = (status, corpo) => r.fulfill({ status, contentType: "application/json", headers: cab, body: JSON.stringify(corpo) });
        if (m === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
        if (u.pathname.endsWith("/modelos")) return j(200, { limite: 2, categorias: cats, modelos });
        if (u.pathname.endsWith("/editor/opcoes")) return j(200, opcoes);
        if (u.pathname.endsWith("/editor/modelo")) return j(200, { gratis: true, svg: svg("#c2185b"), espec: { nome: "Loja da Ana", simbolo: "estrela", layout: "horizontal", fonte: "moderna", paleta: "rose", cores: {}, neon: { ativo: false, cor: "#FF2BD6" } } });
        if (u.pathname.endsWith("/editor/previa")) { ultimaPrevia = JSON.parse(r.request().postData() || "{}").espec; return j(200, { espec: { ...ultimaPrevia, cores: ultimaPrevia.cores || {}, neon: ultimaPrevia.neon || { ativo: false } }, svg: svg(ultimaPrevia.neon?.ativo ? "#7a1fa2" : "#c2185b") }); }
        if (u.pathname.endsWith("/previa")) return r.fulfill({ status: 200, contentType: "image/svg+xml", headers: cab, body: svg("#c2185b") });
        if (u.pathname.endsWith("/situacao")) return j(200, { ilimitado: false, assinante: false, limite: 2, usados: criou, restantes: 2 - criou });
        if (u.pathname.endsWith("/personalizado")) { criou++; corpoPost = JSON.parse(r.request().postData() || "{}"); return j(200, { ok: true, assinante: false, limite: 2, usados: criou, restantes: 2 - criou, svg: svg("#c2185b") }); }
        return j(404, {});
      });
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); try { localStorage.clear(); localStorage.setItem("ferramentas.token", "token-de-teste"); } catch {} });
      await p.click("#aba-logo");
      await p.waitForSelector(".fr-lg-modelo");
      await p.fill("#fr-lg-nome", "Loja da Ana");
      await p.click("#fr-lg-editar"); await p.waitForSelector(".fr-ed-caixa");
      if ((await p.locator(".fr-ed-lista .fr-ed-op").count()) < 15) throw new Error("o editor deveria mostrar fontes, formatos, paletas e neon");
      await p.fill('.fr-ed-caixa input[type="search"]', "pizza"); await ESPERA(p);
      if ((await p.locator(".fr-ed-ic").count()) !== 1) throw new Error("a busca por 'pizza' deveria achar 1 ícone");
      await p.click(".fr-ed-ic"); await p.click('.fr-ed-op:has-text("Máquina"), .fr-ed-op:has-text("Maquina")'); await p.waitForTimeout(400);
      if (!ultimaPrevia || ultimaPrevia.simbolo !== "pizza" || ultimaPrevia.fonte !== "maquina") throw new Error("a prévia não recebeu o ícone e a fonte escolhidos");
      await p.click('.fr-ed-op:has-text("Com neon")'); await p.waitForTimeout(400);
      if (!(await p.locator(".fr-ed-msg").innerText()).includes("assinatura")) throw new Error("o aviso do neon (assinatura) não apareceu");
      await p.click(".fr-ed-caixa .fr-nav .btn:not(.sec)"); await ESPERA(p);
      if (!(await p.locator("#fr-assine").isVisible())) throw new Error("com neon e sem assinatura, deveria abrir a janela 'Assine a Mayvis AI'");
      if (criou) throw new Error("neon sem assinatura não deveria criar o logo");
      await p.click('#fr-assine button:has-text("Agora não")');
      await p.click('.fr-ed-op:has-text("Sem neon")');
      // não pode cortar nem estourar a janela do editor
      const caixa = await p.locator(".fr-ed-caixa").boundingBox(), vp = p.viewportSize();
      if (caixa.x < -1 || caixa.x + caixa.width > vp.width + 1) throw new Error("a janela do editor estoura para o lado");
      await p.click(".fr-ed-caixa .fr-nav .btn:not(.sec)"); await ESPERA(p);
      if (criou !== 1 || corpoPost.espec.simbolo !== "pizza" || corpoPost.espec.nome !== "Loja da Ana") throw new Error("o logo personalizado não foi criado com a receita certa");
      if (!(await p.locator("#fr-lg-pronto").isVisible())) throw new Error("o logo pronto não apareceu");
      await p.locator("#fr-lg-pronto").scrollIntoViewIfNeeded();
    }],
    ...[["catalogo-login", false], ["catalogo-publicar", true]].map(([nome, logado]) => [nome, "vitrine/#ferramentas", async (p) => {
      const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
      const cores = ["#c2185b", "#1d4ed8", "#15803d", "#c2410c", "#6d4aff", "#0e9f8e"];
      const temas = [["claro", "Claro", true], ["escuro", "Escuro", true], ["boutique", "Boutique", false], ["gourmet", "Gourmet", false], ["tech", "Tech", false], ["natural", "Natural", false]].map(([id, nome, gratis]) => ({ id, nome, gratis }));
      let postado = null;
      await p.route(/\/catalogo(\/|$)/, async (r) => {
        const u = new URL(r.request().url()), m = r.request().method();
        if (m === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
        const j = (status, corpo) => r.fulfill({ status, contentType: "application/json", headers: cab, body: JSON.stringify(corpo) });
        if (u.pathname.endsWith("/modelos")) return j(200, { limiteGratis: 12, limitePago: 60, cores, temas });
        if (u.pathname.endsWith("/previa")) return j(200, { html: '<body style="font-family:system-ui;margin:0;padding:24px"><h1>Loja da Ana</h1><p>Prévia do catálogo</p></body>', erros: [] });
        if (m === "GET") return j(200, { catalogo: null, assinante: false, limiteProdutos: 12 });
        postado = JSON.parse(r.request().postData() || "{}");
        return j(200, { ok: true, assinante: false, limiteProdutos: 12, catalogo: { slug: "loja-da-ana", nome: postado.nome, whats: "5551999998888", descricao: "", tema: postado.tema, cor: postado.cor, produtos: postado.produtos.map((x) => ({ ...x, foto: "" })), visitas: 0, link: "https://v.test/c/loja-da-ana" } });
      });
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); try { localStorage.clear(); } catch {} });
      if (logado) await p.evaluate(() => localStorage.setItem("ferramentas.token", "token-de-teste"));
      await p.click("#aba-catalogo");
      await p.waitForSelector("#fr-ct-temas button");
      if ((await p.locator("#fr-ct-temas button").count()) !== 6) throw new Error("deveriam aparecer os 6 temas (grátis e bloqueados)");
      if ((await p.locator("#fr-ct-cores button").count()) !== 6) throw new Error("deveriam aparecer as 6 cores");
      await p.fill("#fr-ct-nome", "Loja da Ana"); await p.fill("#fr-ct-whats", "(51) 99999-8888");
      await p.fill('#fr-ct-produtos input[aria-label="Nome do produto"]', "Vestido azul"); await p.fill('#fr-ct-produtos input[aria-label="Preço (R$)"]', "129,90");
      await p.click("#fr-ct-add");
      if ((await p.locator("#fr-ct-produtos li").count()) !== 2) throw new Error("o segundo produto não apareceu");
      await p.click('#fr-ct-temas button:has-text("Boutique")'); await ESPERA(p);
      if (!logado && !(await p.locator("#fr-ct-convite").isVisible())) throw new Error("o convite do tema bloqueado não apareceu");
      await p.click('#fr-ct-temas button:has-text("Claro")');
      await p.click("#fr-ct-publicar"); await ESPERA(p);
      if (!logado) {
        if (!(await p.locator("#fr-janela").isVisible())) throw new Error("sem login, a janela do Vetorial ID não apareceu ao publicar");
        if (!/cat[aá]logo/i.test(await p.locator("#fr-j-texto").innerText())) throw new Error("a janela não explica que é para o catálogo");
        await p.keyboard.press("Escape");
      } else {
        if (!postado || postado.nome !== "Loja da Ana" || postado.produtos[0].preco !== 12990) throw new Error("o pedido de publicar saiu errado");
        if (!(await p.locator("#fr-ct-pronto").isVisible())) throw new Error("o catálogo publicado não apareceu");
        if (!/\/c\/loja-da-ana/.test(await p.locator("#fr-ct-link").innerText())) throw new Error("o link do catálogo não apareceu");
        await p.locator("#fr-ct-pronto").scrollIntoViewIfNeeded();
      }
    }]),
    ...[["cardapio-login", false], ["cardapio-ler", true]].map(([nome, logado]) => [nome, "vitrine/#ferramentas", async (p) => {
      const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
      const cores = ["#c2185b", "#1d4ed8", "#15803d", "#c2410c", "#6d4aff", "#0e9f8e"];
      const temas = [["claro", "Claro", true], ["escuro", "Escuro", true]].map(([id, nome, gratis]) => ({ id, nome, gratis }));
      let lido = null;
      await p.route(/\/catalogo(\/|$)/, async (r) => {
        const u = new URL(r.request().url()), m = r.request().method();
        if (m === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
        const j = (status, corpo) => r.fulfill({ status, contentType: "application/json", headers: cab, body: JSON.stringify(corpo) });
        if (u.pathname.endsWith("/modelos")) return j(200, { limiteGratis: 12, limitePago: 60, cores, temas });
        if (u.pathname.endsWith("/previa")) return j(200, { html: '<body style="font-family:system-ui;margin:0;padding:24px"><h1>Prévia</h1></body>', erros: [] });
        if (u.pathname.endsWith("/cardapio/ler")) {
          lido = JSON.parse(r.request().postData() || "{}");
          await new Promise((x) => setTimeout(x, 900));
          return j(200, { ok: true, nome: "Cantinho do Sabor", itens: [{ nome: "X-Burger", preco: 1850, desc: "Pão, carne e queijo", categoria: "Lanches" }, { nome: "Suco de laranja", preco: 700, desc: "", categoria: "Bebidas" }], total: 14, cortados: 12, assinante: false, limite: 2, usados: 1, restantes: 1, limiteProdutos: 12 });
        }
        if (u.pathname.endsWith("/cardapio")) return j(200, { assinante: false, limite: 2, usados: 0, restantes: 2, limiteProdutos: 12 });
        return j(200, { catalogo: null, assinante: false, limiteProdutos: 12 });
      });
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); try { localStorage.clear(); } catch {} });
      if (logado) await p.evaluate(() => localStorage.setItem("ferramentas.token", "token-de-teste"));
      await p.click("#aba-cardapio");
      if (!(await p.locator("#painel-cardapio").isVisible())) throw new Error("a aba Cardápio não abriu");
      if (!(await p.locator("#fr-cd-ler").isDisabled())) throw new Error("sem arquivo, o botão de ler deveria estar desligado");
      if (await p.locator("#fr-cd-lendo").isVisible()) throw new Error("o aviso de leitura não deveria aparecer antes de ler");
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
      await p.setInputFiles("#fr-cd-arquivo", [{ name: "cardapio.png", mimeType: "image/png", buffer: png }]);
      await p.waitForSelector("#fr-cd-arquivos li");
      if (await p.locator("#fr-cd-ler").isDisabled()) throw new Error("com arquivo, o botão de ler deveria ligar");
      await p.setInputFiles("#fr-cd-arquivo", [{ name: "carta.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n") }]);
      await ESPERA(p);
      if (!/sozinho/.test(await p.locator("#fr-cd-aviso").innerText())) throw new Error("misturar foto e PDF deveria avisar");
      await p.click("#fr-cd-ler"); await ESPERA(p);
      if (!logado) {
        if (!(await p.locator("#fr-janela").isVisible())) throw new Error("sem login, a janela do Vetorial ID não apareceu ao ler");
        if (!/cardápio/i.test(await p.locator("#fr-j-texto").innerText())) throw new Error("a janela não explica que é para ler o cardápio");
        if (lido) throw new Error("sem login não pode enviar o cardápio");
        await p.keyboard.press("Escape");
        return;
      }
      if (!(await p.locator("#fr-cd-lendo").isVisible())) throw new Error("o aviso de leitura não apareceu");
      if (!/Lendo/.test(await p.locator("#fr-cd-frase").innerText())) throw new Error("a frase de andamento não apareceu");
      await p.waitForSelector("#fr-ct-revisar:not([hidden])", { timeout: 8000 });
      if (!lido || lido.arquivos.length !== 1 || lido.arquivos[0].mime !== "image/jpeg") throw new Error("a foto deveria seguir como JPEG");
      if (!(await p.locator("#painel-catalogo").isVisible())) throw new Error("depois de ler, deveria abrir o editor do catálogo");
      if ((await p.locator("#fr-ct-produtos li").count()) !== 2) throw new Error("os 2 itens lidos deveriam estar no editor");
      if ((await p.inputValue('#fr-ct-produtos input[aria-label="Preço (R$)"]')) !== "18,50") throw new Error("o preço deveria aparecer em reais");
      if ((await p.inputValue("#fr-ct-nome")) !== "Cantinho do Sabor") throw new Error("o nome do negócio deveria ser preenchido");
      if (!/12 itens ficaram de fora/.test(await p.locator("#fr-ct-revisar-p").innerText())) throw new Error("deveria avisar os itens que ficaram de fora do plano");
      await p.locator("#fr-ct-revisar").scrollIntoViewIfNeeded();
    }]),
    ...[["site-login", false], ["site-publicar", true]].map(([nome, logado]) => [nome, "vitrine/", async (p) => {
      const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
      const temas = [["creme", "Creme", true], ["claro", "Claro", true], ["rosa", "Rosa suave", false], ["escuro", "Escuro", false], ["noite", "Azul noite", false]].map(([id, nome, gratis]) => ({ id, nome, gratis, fundo: "#fff", texto: "#000" }));
      const layouts = [["banner", "Banner no topo", true], ["servicos", "Serviços em lista", true], ["loja", "Vitrine de produtos", false], ["cartao", "Cartão de visita", false], ["galeria", "Galeria de fotos", false]].map(([id, nome, gratis]) => ({ id, nome, gratis, desc: "Descrição do formato " + nome }));
      const textos = Object.fromEntries(["salao", "barbearia", "manicure", "estetica", "loja", "outro"].map((id) => [id, { slogan: "Beleza e cuidado do seu jeito", sobre: "{nome} é um espaço pensado para você." }]));
      let postado = null;
      await p.route(/\/sitev(\/|$)/, async (r) => {
        const u = new URL(r.request().url()), m = r.request().method();
        if (m === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
        const j = (status, corpo) => r.fulfill({ status, contentType: "application/json", headers: cab, body: JSON.stringify(corpo) });
        if (u.pathname.endsWith("/modelos")) return j(200, { layouts, limites: { gratis: { fotos: 6, servicos: 8 }, pago: { fotos: 9, servicos: 20 } }, nichos: [{ id: "salao", nome: "Salão de beleza" }, { id: "loja", nome: "Loja" }, { id: "outro", nome: "Outro negócio" }], temas, logos: [{ id: "mod-1", nome: "Moderno 1", gratis: true }, { id: "mod-3", nome: "Moderno 3", gratis: true }], textos });
        if (u.pathname.endsWith("/previa")) return j(200, { html: '<body style="font-family:system-ui;margin:0;padding:24px"><h1>Studio da Ana</h1><p>Prévia do site</p></body>', erros: [] });
        if (m === "GET") return j(200, { site: null, assinante: false, limites: { fotos: 6, servicos: 8 } });
        postado = JSON.parse(r.request().postData() || "{}");
        return j(200, { ok: true, assinante: false, site: { slug: "studio-da-ana", link: "https://v.test/w/studio-da-ana", nome: postado.nome, whats: "5551999998888", nicho: "salao", cidade: "", cfg: { tema: postado.tema, cor: postado.cor, layout: postado.layout, fonte: postado.fonte, slogan: "", sobre: "" }, servicos: [], fotos: [], logoModelo: postado.logoModelo || "", visitas: 0 } });
      });
      await p.route(/\/ferramentas\/logo\/previa/, (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", headers: cab, body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#c2185b"/></svg>' }));
      await p.evaluate(() => { try { localStorage.clear(); } catch {} });
      if (logado) await p.evaluate(() => localStorage.setItem("ferramentas.token", "token-de-teste"));
      await p.reload(); // o assistente já carrega as opções ao abrir a página: precisa abrir com os mocks de pé
      await p.waitForSelector("#fr-st-nicho option", { state: "attached" });
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); });
      if (!(await p.locator('.fr-passo[data-passo="1"]').isVisible())) throw new Error("o assistente deveria abrir no passo 1");
      // passo 1 não avança sem nome e WhatsApp
      await p.click("#fr-st-segue"); await ESPERA(p);
      if (!(await p.locator("#fr-st-aviso").isVisible())) throw new Error("deveria avisar que falta o nome");
      await p.fill("#fr-st-nome", "Studio da Ana"); await p.fill("#fr-st-whats", "(51) 99999-8888");
      if (!/Studio da Ana/.test(await p.inputValue("#fr-st-sobre"))) throw new Error("o texto pronto não usou o nome do negócio");
      await p.click("#fr-st-segue");
      if (!(await p.locator('.fr-passo[data-passo="2"]').isVisible())) throw new Error("não foi para o passo 2 (logo)");
      if ((await p.locator("#fr-st-logos button").count()) !== 4) throw new Error("deveriam aparecer 'personalizar', 'sem logo' e os 2 modelos");
      await p.click('#fr-st-logos button[aria-label="Moderno 1"]');
      await p.click("#fr-st-segue");
      if ((await p.locator("#fr-st-layouts button").count()) !== 5) throw new Error("deveriam aparecer os 5 formatos");
      if ((await p.locator("#fr-st-fontes button").count()) !== 6) throw new Error("deveriam aparecer as 6 fontes");
      await p.click('#fr-st-layouts button:has-text("Vitrine de produtos")'); await ESPERA(p);
      if (!logado && !(await p.locator("#fr-st-convite").isVisible())) throw new Error("o convite do formato bloqueado não apareceu");
      await p.click("#fr-st-segue"); await ESPERA(p);
      if (!(await p.locator("#fr-assine").isVisible())) throw new Error("ao continuar com formato de assinatura, deveria abrir a janela 'Assine a Mayvis AI'");
      if (!(await p.locator('.fr-passo[data-passo="3"]').isVisible())) throw new Error("deveria continuar no passo 3 enquanto o formato for de assinatura");
      await p.click('#fr-assine button:has-text("Agora não")');
      await p.click('#fr-st-layouts button:has-text("Serviços em lista")');
      if (await p.locator("#fr-st-convite").isVisible()) throw new Error("o convite deveria sumir no formato grátis");
      await p.click('#fr-st-temas button:has-text("Azul noite")'); await ESPERA(p);
      if (!(await p.locator("#fr-st-convite").isVisible())) throw new Error("o convite do tema bloqueado não apareceu");
      await p.click('#fr-st-temas button:has-text("Creme")'); await p.click('#fr-st-fontes button:has-text("Cursiva")');
      await p.click("#fr-st-segue");
      await p.click("#fr-st-add-serv");
      await p.fill('#fr-st-servicos input[aria-label="Nome do serviço"]', "Corte"); await p.fill('#fr-st-servicos input[aria-label="Preço (R$)"]', "60,00");
      await p.click("#fr-st-segue");
      if (!(await p.locator('.fr-passo[data-passo="5"]').isVisible())) throw new Error("não chegou no passo de publicar");
      if ((await p.locator("#fr-st-revisao li").count()) < 5) throw new Error("a revisão não apareceu");
      await p.click("#fr-st-publicar"); await ESPERA(p);
      if (!logado) {
        if (!(await p.locator("#fr-janela").isVisible())) throw new Error("sem login, a janela do Vetorial ID não apareceu ao publicar o site");
        if (!/site/i.test(await p.locator("#fr-j-texto").innerText())) throw new Error("a janela não explica que é para o site");
        await p.keyboard.press("Escape");
        if (await p.locator('.fr-passo[data-passo="6"]').isVisible()) throw new Error("o kit não deveria abrir antes de publicar");
      } else {
        if (!postado || postado.nome !== "Studio da Ana" || postado.servicos[0].preco !== 6000 || postado.layout !== "servicos" || postado.fonte !== "cursiva" || postado.logoModelo !== "mod-1") throw new Error("o pedido de publicar saiu errado: " + JSON.stringify(postado));
        if (!(await p.locator("#fr-st-pronto").isVisible())) throw new Error("o site publicado e o kit não apareceram");
        if ((await p.locator(".fr-kit-c[data-kit]").count()) !== 4) throw new Error("o kit deveria ter 4 ferramentas");
        if (!/\/cartao$/.test((await p.locator("#fr-kit-cartao").getAttribute("href")) || "")) throw new Error("o cartão de visita online deveria apontar para /cartao do site");
        await p.click('.fr-kit-c[data-kit="panfleto"]'); await ESPERA(p);
        if (!(await p.locator("#painel-panfleto").isVisible())) throw new Error("o kit não abriu o panfleto");
        if ((await p.inputValue("#fr-pf-loja")) !== "Studio da Ana") throw new Error("o panfleto não veio com o nome do negócio");
        await p.click("#modo-criar"); await p.locator("#fr-st-pronto").scrollIntoViewIfNeeded();
      }
    }]),
    ["menu-topo", "enterprises.html", async (p) => {
      const largura = await p.evaluate(() => window.innerWidth);
      if (largura < 960) return; // no celular quem manda é o menu de baixo (.dock)
      const itens = await p.locator(".topo nav > a:visible, .topo nav > details:visible").count();
      if (itens > 6) throw new Error("o menu do topo está com itens demais na mesma linha: " + itens);
      const nomes = await p.locator(".topo nav > details:visible > summary").allInnerTexts();
      if (nomes.join("|") !== "Enterprises|Gaming|Grátis") throw new Error("os menus do topo deveriam ser Enterprises, Gaming e Grátis, mas são: " + nomes.join("|"));
      await p.click(".topo details.mn:nth-of-type(1) summary");
      if (!(await p.locator(".topo details.mn[open] .mn-lista").isVisible())) throw new Error("a lista de Enterprises não abriu");
      for (const h of ["enterprises.html", "vyntenial.html", "vlop-clean.html", "15-browser.html#pro"]) if (!(await p.locator(`.topo details.mn[open] a[href="${h}"]`).isVisible())) throw new Error("falta na lista de Enterprises: " + h);
      await p.click(".topo details.mn:nth-of-type(2) summary");
      if ((await p.locator(".topo details.mn[open]").count()) !== 1) throw new Error("só um menu deveria ficar aberto");
      for (const h of ["gaming.html", "royalhub.html", "voxix.html", "15-browser.html#gaming"]) if (!(await p.locator(`.topo details.mn[open] a[href="${h}"]`).isVisible())) throw new Error("falta na lista de Gaming: " + h);
      await p.click(".topo details.mn:nth-of-type(3) summary");
      if (!(await p.locator('.topo details.mn[open] a[href="criar/"]').isVisible())) throw new Error("falta Criar meu site na lista Grátis");
      if (!(await p.locator('.topo details.mn[open] a[href="vetortools/"]').isVisible())) throw new Error("falta o VetorTools na lista Grátis");
    }],
    ["cabecalho-igual", "enterprises.html", async (p) => {
      const base = new URL(p.url()).origin; // o cabeçalho e o menu de baixo são os MESMOS em toda página (o Toni reclamou que o layout mudava ao entrar num app)
      const ref = {};
      for (const pg of ["index.html", "mayvis-ai.html", "suite.html", "enterprises.html", "gaming.html", "gratis.html", "vyntenial.html", "vlop-clean.html", "15-browser.html", "royalhub.html", "voxix.html", "mudanux.html", "quem-somos.html"]) {
        await p.goto("about:blank"); await p.goto(`${base}/${pg}`);
        const f = await p.evaluate(() => ({
          menus: [...document.querySelectorAll(".topo nav > details > summary")].map((e) => e.textContent.trim()).join("|"),
          links: [...document.querySelectorAll(".topo nav > a")].map((e) => e.textContent.trim()).join("|"),
          dock: [...document.querySelectorAll(".dock a")].map((e) => e.textContent.trim()).join("|"),
          antigos: document.querySelectorAll("nav.abas-m, .faixa-ig, .topo .wrap").length,
        }));
        if (f.antigos) throw new Error(pg + " ainda tem o cabeçalho antigo (abas-m, faixa-ig ou .wrap no topo)");
        if (f.menus !== "Enterprises|Gaming|Grátis") throw new Error(pg + " com menus diferentes: " + f.menus);
        if (!/Entrar/.test(f.links) || !/Preço/.test(f.links)) throw new Error(pg + " sem Preço/Entrar no topo: " + f.links);
        if (f.dock !== "Mayvis AI|Suíte|Grátis|Planos|Dúvidas") throw new Error(pg + " com menu de baixo diferente: " + f.dock);
        ref[pg] = f.links;
        if (f.links.replace(/^Mayvis AI/, "") !== (ref["index.html"] || f.links).replace(/^Mayvis AI/, "")) throw new Error(pg + " com links do topo diferentes da home: " + f.links);
      }
    }],
    ["areas-da-suite", "enterprises.html", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("v")));
      for (const h of ["./", "vyntenial.html", "vlop-clean.html", "15-browser.html#pro", "criar/", "pdf/"]) if ((await p.locator(`main a[href="${h}"]`).count()) < 1) throw new Error("a página Enterprises não leva a " + h);
      if ((await p.locator('main a[href="royalhub.html"]').count()) !== 0) throw new Error("produto gamer apareceu na área Enterprises");
    }],
    ["escala-entrada", "escala/", async (p) => {
      if (!(await p.locator('[data-papel="colab"][aria-pressed="true"]').count())) throw new Error("a Escala deveria abrir em Colaborador");
      await p.locator('[data-papel="coord"]').click();
      if (!(await p.locator("#b-vid").isVisible())) throw new Error("falta entrar com o Vetorial ID");
    }],
    ...[["coordenador", escalaComoCoordenador, 6], ["colaborador", escalaComoColaborador, 3]].map(([quem, entrar, passos]) => [`escala-guia-${quem}`, "escala/", async (p) => {
      await entrar(p, true);
      await p.locator(".guia").waitFor();
      for (let i = 1; i < passos; i++) await p.locator('[data-g="depois"]').click();
      if (!(await p.getByText(`${passos} de ${passos}`).isVisible())) throw new Error("o guia deveria chegar ao último passo");
      await p.locator('[data-g="depois"]').click();
      if (await p.locator(".guia").isVisible()) throw new Error("o guia deveria fechar");
      await p.locator("#ajuda").click();
      await p.locator(".guia").waitFor();
    }]),
    ["escala-ciclo-16-a-15", "escala/", async (p) => {
      await escalaComoCoordenador(p, false, true);
      const dias = diasSeguidos(new Date(Date.UTC(2026, 10, 16)), new Date(Date.UTC(2026, 11, 15)));
      await p.locator('[data-comeco="importar"]').click();
      await p.fill("#csv", csvDe(dias, ["Ana;M", "Bia;M", "Caio;T", "Davi;T", "Edu;N", "Fia;N"]));
      await p.locator('[data-act="read"]').click();
      await p.locator('[data-uso][value="anterior"]').check();
      if (!(await p.getByText("16/12 a 15/01").isVisible())) throw new Error("a importação deveria seguir o mesmo ciclo (16 a 15)");
      await p.locator('[data-act="use"]').click();
      const titulo = () => p.locator(".months b").innerText();
      if (!/^16\/12 a 15\/01\//.test(await titulo())) throw new Error("mês errado: " + (await titulo()));
      await p.locator('[data-month="1"]').click();
      if (!/^16\/01 a 15\/02\//.test(await titulo())) throw new Error("mês seguinte errado: " + (await titulo()));
      await p.locator('[data-now]').click();
      await p.locator('nav [data-tab="Mais"]').click(); await p.locator('#app [data-tab="Regras"]').click();
      await p.selectOption("[data-corte]", "21");
      await p.locator('#dlg button.pri').click();
      await p.locator('nav [data-tab="Escala"]').click();
      if (!/^16\/12 a 20\/01\//.test(await titulo())) throw new Error("depois de mudar o dia: " + (await titulo()));
      await p.locator('[data-month="1"]').click();
      if (!/^21\/01 a 20\/02\//.test(await titulo())) throw new Error("mês seguinte ao mudar o dia: " + (await titulo()));
    }],
    ["escala-ler-foto", "escala/", async (p) => {
      const linha = (v) => Array.from({ length: 30 }, (_, i) => v[i] ?? "");
      const lida = { inicio: "2026-11-16", fim: "2026-12-15", restantes: 4, limite: 5, pessoas: [
        { nome: "Pessoa de nome bem comprido", g: "M", entrada: "07:00", saida: "15:20", c: linha(["", "X", "?"]) },
        { nome: "Bruno", g: "T", entrada: "15:00", saida: "23:20", c: linha(["-", "-", "10"]) }] };
      await p.route("**/escala-api/**", (rota) => {
        const c = new URL(rota.request().url()).pathname;
        rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c === "/escala-api/coordenador" ? { codigo: "abc123", nome: "Chefe", versao: 0, dados: null, acessos: [] } : c === "/escala-api/ler-foto" ? lida : { versao: 1, restantes: 5 }) });
      });
      await p.evaluate(() => { localStorage.setItem("escala.coord", "token-de-teste"); localStorage.setItem("escala.guia.coord", "1"); });
      await p.reload();
      await p.locator('[data-comeco="importar"]').click();
      await p.setInputFiles("#arq-foto", { name: "escala.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 teste") });
      await p.fill("[data-linicio]", "2026-12-16");
      await p.locator("[data-linicio]").press("Tab");
      if (!(await p.getByText("Vai até 14/01/2027").isVisible())) throw new Error("o fim deveria acompanhar o primeiro dia");
      await p.locator('[data-foto="conferi"]').click();
      if (!(await p.getByText("Ainda há casas com ?").isVisible())) throw new Error("dúvida deveria travar");
      await p.locator('[data-lcel="0|2"]').fill("X");
      await p.locator('[data-lcel="0|2"]').press("Tab");
      await p.locator('[data-foto="conferi"]').click();
      await p.locator('[data-act="use"]').click();
      await p.locator('nav [data-tab="Escala"]').waitFor();
    }],
    ["escala-comeco", "escala/", async (p) => {
      await escalaComoCoordenador(p, false, true);
      await p.locator('[data-comeco="importar"]').waitFor();
      if (await p.getByText("Bruno").count()) throw new Error("não pode abrir com nomes de mentira");
    }],
    ["escala-cadastro-e-ajustes", "escala/", async (p) => {
      await escalaComoCoordenador(p, false, true);
      await p.locator('[data-comeco="cadastrar"]').click();
      await p.fill("[data-inicio]", "2026-12-16");
      if ((await p.inputValue("[data-fim]")) !== "2027-01-15") throw new Error("o fim deveria ser sugerido um mês depois");
      await p.fill("[data-fim]", "2027-01-15");
      if (!(await p.getByText("16/01 a 15/02").isVisible())) throw new Error("a escala seguinte deveria ir de 16 a 15");
      for (const [nome, turno] of [["Ana", "M"], ["Bia", "M"], ["Caio", "M"], ["Davi", "T"], ["Eva", "T"], ["Fia", "T"]]) {
        await p.fill("#f-novo [name=name]", nome); await p.selectOption("#f-novo [name=g]", turno); await p.locator("#f-novo button").click();
      }
      await p.locator('[data-act="criar"]').click();
      await p.locator('nav [data-tab="Equipe"]').click();
      // Ana ganha um segundo horário (tarde); a saída é calculada sozinha
      await p.locator("details.gente summary").first().click(); await p.locator("[data-edit]").first().click();
      await p.fill("#dlg [name=t0]", "08:00"); await p.selectOption("#dlg [name=g1]", "T");
      if ((await p.locator("#dlg [name=f0]").inputValue()) !== "17:24") throw new Error("a saída de 08:00 deveria ser 17:24 (42h em 5x2)");
      await p.locator("#dlg button.pri").click();
      if (!(await p.getByText("Manhã 08:00–17:24 ou Tarde 15:00–00:24").count())) throw new Error("os horários da pessoa não mudaram");
      await p.locator('nav [data-tab="Escala"]').click();
      await p.locator('[data-view="grade"]').click();
      const casas = () => p.locator("#app [data-cell]").allInnerTexts();
      await p.locator("#app [data-cell]").first().click();
      await p.locator('#dlg [name=c][value="W"]').check(); await p.locator('#dlg [name=hh][value="T|15:00"]').check(); await p.locator('#dlg [name=x][value="60"]').check();
      if (!(await p.locator("#dlg [data-saida]").innerText()).includes("01:24")) throw new Error("a hora extra não entrou na saída");
      await p.locator("#dlg button.pri").click();
      const depois = await casas();
      if (depois[0] !== "15+") throw new Error("a casa deveria mostrar 15+, veio " + depois[0]);
      await p.locator('nav [data-tab="Equipe"]').click(); await p.locator('nav [data-tab="Escala"]').click();
      if ((await casas()).join() !== depois.join()) throw new Error("o ajuste à mão não ficou");
      // atestado de 5 dias tocando na casa
      await p.locator("#app [data-cell]").nth(1).click();
      await p.locator('#dlg [name=c][value="AT"]').check(); await p.fill("#dlg [name=ate]", "2026-12-21"); await p.locator("#dlg button.pri").click();
      for (let i = 0; i < 8; i++) { await p.waitForTimeout(250); if (!(await p.locator("#dlg[open]").count())) break; await p.locator('#dlg [value="no"], #dlg button.pri').first().click(); }
      if ((await casas()).slice(1, 6).join() !== "AT,AT,AT,AT,AT") throw new Error("o atestado de 5 dias não entrou: " + (await casas()).slice(0, 7));
      // férias de 30 dias continuam na escala seguinte
      await p.locator('[data-act="ausencia"]').click();
      await p.locator("#dlg label.opcao", { hasText: "Davi" }).click();
      await p.locator('#dlg [name=c][value="FE"]').check();
      await p.fill("#dlg [name=de]", "2027-01-04"); await p.locator("#dlg [name=de]").press("Tab");
      await p.fill("#dlg [name=ate]", "2027-02-02");
      await p.locator("#dlg button.pri").click();
      // se o turno ficar com gente de menos, aparecem sugestões de cobertura: recusa todas
      for (let i = 0; i < 8; i++) { await p.waitForTimeout(250); if (!(await p.locator("#dlg[open]").count())) break; await p.locator('#dlg [value="no"], #dlg button.pri').first().click(); }
      await p.locator('[data-month="1"]').click();
      const davi = await p.locator("#app tr", { hasText: "Davi" }).locator("[data-cell]").allInnerTexts();
      if (davi.slice(0, 18).some((v) => v !== "FE") || davi[18] === "FE") throw new Error("as férias deveriam ir até 02/02: " + davi.slice(0, 20));
      // atestado deixando o turno com gente de menos: tem de sugerir cobertura
      await p.locator("[data-now]").click();
      await p.locator('[data-act="ausencia"]').click();
      for (const nome of ["Eva", "Fia"]) await p.locator("#dlg label.opcao", { hasText: nome }).click();
      await p.locator('#dlg [name=c][value="FN"]').check();
      await p.fill("#dlg [name=de]", "2026-12-23"); await p.locator("#dlg [name=de]").press("Tab");
      if ((await p.inputValue("#dlg [name=ate]")) !== "2026-12-26") throw new Error("folga de Natal deveria sugerir 4 dias");
      await p.locator("#dlg button.pri").click();
      await p.locator("#dlg[open] h2").filter({ hasText: "·" }).waitFor();
      if (!(await p.locator("#dlg").innerText()).includes("mínimo")) throw new Error("deveria avisar que o turno ficou abaixo do mínimo");
    }],
    ["escala-importar-vigente", "escala/", async (p) => {
      await escalaComoCoordenador(p, false, true);
      const h = new Date(), dias = diasSeguidos(new Date(Date.UTC(h.getFullYear(), h.getMonth(), 1)), new Date(Date.UTC(h.getFullYear(), h.getMonth() + 1, 0)));
      await importarEquipe(p, dias, ["Ana;M", "Bia;M", "Caio;T", "Davi;T"]);
      if (!(await p.getByText("Toque em qualquer casa para ajustar").isVisible())) throw new Error("a escala vigente deveria abrir para ajuste");
      if (!(await p.locator("#app td button.erro").count())) throw new Error("os erros deveriam estar marcados");
      if ((await p.locator("#app [data-cell]").first().innerText()).trim() !== "") throw new Error("o horário principal deveria ficar em branco");
      await p.locator("#app td button.erro").first().click();
      await p.locator('#dlg [name=c][value="X"]').check();
      await p.locator("#dlg button.pri").click();
      for (let i = 0; i < 8; i++) { await p.waitForTimeout(250); if (!(await p.locator("#dlg[open]").count())) break; await p.locator('#dlg [value="no"], #dlg button.pri').first().click(); }
      if (!(await p.locator("#app [data-cell]", { hasText: "X" }).count())) throw new Error("o ajuste não entrou");
    }],
    ["escala-duas-e-excluir", "escala/", async (p) => {
      await escalaComoCoordenador(p, false, true);
      const h = new Date(), mes = (k) => diasSeguidos(new Date(Date.UTC(h.getFullYear(), h.getMonth() + k, 1)), new Date(Date.UTC(h.getFullYear(), h.getMonth() + k + 1, 0)));
      const csv = (dias) => ["Nome;Turno;" + dias.join(";"), ...["Ana;M", "Bia;M", "Caio;T", "Davi;T"].map((l) => l + ";".repeat(dias.length))].join("\n");
      await p.locator('[data-comeco="importar"]').click();
      await p.fill("#csv", csv(mes(0)));
      await p.locator('[data-act="read"]').click();
      await p.locator('[data-act="outra"]').click();
      await p.fill("#csv", csv(mes(1)));
      await p.locator('[data-act="read"]').click();
      if (!(await p.getByText("Duas escalas juntas").isVisible())) throw new Error("as duas deveriam juntar");
      await p.locator('[data-act="use"]').click();
      if (!(await p.getByText("Também carreguei").isVisible())) throw new Error("a próxima deveria vir junto");
      await p.locator("[data-painel=\"opcoes\"]").click();
      await p.locator('[data-act="excluir"]').click();
      await p.locator("#dlg button.pri").click();
      if (!(await p.getByText("Escala excluída").isVisible())) throw new Error("deveria ficar vazia");
      await p.locator('[data-month="1"]').click();
      if (!(await p.locator("#app [data-view]").count())) throw new Error("a próxima não deveria sumir");
      await p.locator("[data-now]").click();
      if (!(await p.locator('[data-act="nova"]').isVisible())) throw new Error("não pode gerar sozinha");
    }],
    // janela do dia aberta, para a foto das telas
    ["escala-janela-do-dia", "escala/", async (p) => {
      await escalaComoCoordenador(p);
      await p.locator('[data-view="grade"]').click();
      await p.locator("#app [data-cell]").first().click();
      await p.locator('#dlg [name=c][value="W"]').check();
      await p.locator("#dlg [name=fim]").fill("13:30");
      if (!(await p.getByText("saída ajustada por você").isVisible())) throw new Error("a saída digitada não valeu");
      await p.locator("#dlg [data-auto]").scrollIntoViewIfNeeded();
    }],
    ["escala-saida-da-pessoa", "escala/", async (p) => {
      await escalaComoCoordenador(p);
      await p.locator('[data-tab="Equipe"]').first().click();
      await p.locator("details.gente summary").nth(1).click();
      await p.locator("details.gente[open] [data-edit]").click();
      await p.locator("#dlg [name=f0]").fill("14:00");
      if (!(await p.getByText("Saída ajustada por você").isVisible())) throw new Error("a saída da pessoa não foi marcada como ajustada");
    }],
    // escala guardada na versão anterior: refeita, com as férias continuando e ninguém em turno que não é dele
    ["escala-versao-antiga", "escala/", async (p) => {
      const dados = await p.evaluate(() => {
        const nomes = [["Ana", "M"], ["Bia", "M"], ["Lia", "I"], ["Nei", "N"], ["Oto", "N"]], dias = [], hist = {};
        for (let d = new Date("2026-11-16T12:00:00Z"); d <= new Date("2026-12-15T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) dias.push(d.toISOString().slice(0, 10));
        for (const [n, g] of nomes) hist[n] = { g, c: dias.map((d) => (n === "Lia" && d >= "2026-11-24" ? "FE" : "")) };
        return { old: [dias[0], dias.at(-1)], months: {}, hist, plan: {}, lock: "2026-12-16", manual: [], made: "", released: "", pub: null, n: 6, rascunho: [], emps: nomes.map(([name, g], i) => ({ id: "p" + i, name, g, start: "2026-12-16", end: null })), cfg: { off: 1, rest: 11, min: { M: 2, I: 0, T: 0, N: 2 }, max: 6, corte: 16, time: { M: ["07:00", 500], I: ["11:00", 500], T: ["15:00", 500], N: ["23:00", 500] } } };
      });
      await escalaCom(p, "escala.coord", { "/escala-api/coordenador": { codigo: "abc123", nome: "Chefe", versao: 3, dados, acessos: [] } });
      await p.locator('[data-view="grade"]').click();
      const lia = await p.locator("#app tr", { hasText: "Lia" }).locator("[data-cell]").allInnerTexts();
      if (lia.slice(0, 8).some((v) => v !== "FE") || lia[8] === "FE") throw new Error("as férias deveriam ir até 23/12: " + lia.slice(0, 10));
      if (lia.slice(8).some((v) => !["", "X"].includes(v.trim()))) throw new Error("quem só tem um horário não pode cobrir outro turno: " + lia);
      if (!(await p.getByText("Lia: férias até 23/12").count())) throw new Error("deveria avisar das férias que continuam");
      // 16/12 é quarta: quem não folgou na segunda e na terça tem 2 folgas até domingo
      const folgasAte = async (nome, n) => (await p.locator("#app tr", { hasText: nome }).locator("[data-cell]").allInnerTexts()).slice(0, n).filter((v) => v === "X").length;
      for (const nome of ["Ana", "Bia", "Nei", "Oto"]) if ((await folgasAte(nome, 4)) !== 2) throw new Error(nome + " deveria ter 2 folgas de quarta a sábado, além do domingo; tem " + (await folgasAte(nome, 4)));
      // semanas cheias: 2 folgas cada
      for (const nome of ["Ana", "Bia", "Nei", "Oto"]) { const l = await p.locator("#app tr", { hasText: nome }).locator("[data-cell]").allInnerTexts(); for (let i = 5; i + 7 <= l.length; i += 7) if (l.slice(i, i + 6).filter((v) => v === "X").length !== 2) throw new Error(nome + " sem 2 folgas na semana " + i + ": " + l.slice(i, i + 7)); }
      // tirou as férias: as folgas da semana voltam
      await p.locator("[data-tiraus]").first().click(); await p.locator("#dlg button.pri").click();
      for (const [ini, fim] of [[0, 4], [5, 11]]) { const l = await p.locator("#app tr", { hasText: "Lia" }).locator("[data-cell]").allInnerTexts(); if (l.slice(ini, fim).filter((v) => v === "X").length !== 2) throw new Error("Lia sem folgas depois de tirar as férias: " + l.slice(ini, fim)); }
    }],
    ["escala-tour-domingo", "escala/", async (p) => {
      await escalaComoCoordenador(p, false, true);
      await p.evaluate(() => localStorage.removeItem("escala.tour"));
      await importarEquipe(p, mesPassado());
      const tour = p.locator("#tour");
      await tour.waitFor();
      await tour.getByRole("button", { name: "Feito ✓" }).click();
      await p.locator("#domingos.alvo").waitFor();
      await p.locator('#domingos [data-dom="e1|alt"], #domingos [data-dom="p1|alt"]').click();
      if ((await p.locator('#domingos [aria-pressed="true"]', { hasText: "domingo não" }).count()) !== 1) throw new Error("a escolha do domingo não ficou marcada");
      await tour.getByRole("button", { name: "Feito ✓" }).click();
      await p.locator("#regra-domingo.alvo").waitFor();
      await p.locator('[data-domextra="0"]').click(); await p.locator('[data-domextra="1"]').click();
      await p.locator("#regra-domingo.alvo").waitFor();
      await tour.getByRole("button", { name: "Depois" }).click();
      await p.locator('#app [data-act="ausencia"].alvo').waitFor();
      // o botão destacado não pode ficar escondido atrás do tour
      const alvo = await p.locator(".alvo").boundingBox(), caixa = await tour.boundingBox();
      if (alvo.y + alvo.height > caixa.y) throw new Error("o tour cobre o botão destacado");
      await tour.getByRole("button", { name: "Feito ✓" }).click();
      await p.locator("#acoes.alvo").waitFor();
      if ((await tour.locator(".passos .ok").count()) !== 3) throw new Error("deveriam ser 3 passos marcados");
      await p.screenshot({ path: "/tmp/tour.png" });
      await tour.getByRole("button", { name: "Concluir ✓" }).click();
      if (await tour.count()) throw new Error("o tour deveria fechar");
      await p.locator('nav [data-tab="Mais"]').click();
      await p.locator('#app [data-act="tour"]').click();
      await p.locator("#tour").waitFor();
      await p.screenshot({ path: "/tmp/tour2.png" });
    }],
    ["escala-sugerir-ajustes", "escala/", async (p) => {
      await escalaComoCoordenador(p);
      await p.locator('[data-view="grade"]').click();
      // tira o domingo de folga de uma pessoa para ter o que corrigir
      await p.evaluate(() => { for (const d of Object.keys(S.plan.p1)) if (dow(d) === 0) S.plan.p1[d] = { c: "W" }; render(); });
      await p.locator('nav [data-tab="Mais"]').click(); await p.locator('#app [data-tab="Alertas"]').click();
      const antes = await p.evaluate(() => JSON.stringify(S.plan));
      await p.locator('[data-act="sugerir"]').click();
      await p.locator("#sugestoes").waitFor();
      if (!(await p.locator("#sugestoes [data-marca]").count())) throw new Error("deveria haver sugestões");
      if ((await p.evaluate(() => JSON.stringify(S.plan))) !== antes) throw new Error("nada pode mudar antes de aplicar");
      await p.screenshot({ path: "/tmp/sugestoes.png" });
      await p.locator('[data-act="aplicar"]').click();
      await p.getByText("ajuste(s) aplicado(s)").waitFor();
      if ((await p.evaluate(() => JSON.stringify(S.plan))) === antes) throw new Error("as sugestões não foram aplicadas");
      await p.locator('[data-act="desfazer"]').click();
      if ((await p.evaluate(() => JSON.stringify(S.plan))) !== antes) throw new Error("desfazer não voltou");
      await p.locator('[data-act="sugerir"]').click();
      await p.locator("#sugestoes").waitFor();
    }],
    ["escala-acesso-do-colaborador", "escala/", async (p) => {
      await escalaComoCoordenador(p);
      await p.route("**/escala-api/acessos", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ login: "bruno", senha: "k7m2qd" }) }));
      await p.locator('nav [data-tab="Equipe"]').click(); await p.locator("details.gente summary").nth(1).click();
      await p.locator("details.gente[open] [data-access]").click();
      await p.locator("#dlg").getByText("Senha provisória").first().waitFor();
      if (!(await p.locator('#dlg a[href^="https://wa.me/"]').isVisible()) || !(await p.locator("#b-copiar").isVisible())) throw new Error("falta mandar o acesso para a pessoa");
    }],
    ["escala-imprimir", "escala/", async (p) => {
      await escalaComoCoordenador(p);
      await p.locator('[data-act="exportar"]').click();
      await p.fill("#feriados", "02/02, 20/09"); await p.locator("#feriados").blur();
      const baixa = p.waitForEvent("download"); await p.locator("#b-pdf").click();
      if (!(await baixa).suggestedFilename().endsWith(".pdf")) throw new Error("o PDF não saiu");
      const foto = p.waitForEvent("download"); await p.locator("#b-jpg").click();
      if (!(await foto).suggestedFilename().endsWith(".jpg")) throw new Error("a imagem não saiu");
      await p.evaluate(() => { window.print = () => { window.__imprimiu = true; }; });
      await p.locator("#b-imprimir").click();
      await p.waitForFunction(() => window.__imprimiu && document.querySelector("#impressao img"));
      if (!(await p.evaluate(() => feriadosDoAno(2026)["2026-04-03"] === "Sexta-feira Santa"))) throw new Error("a data da Sexta-feira Santa está errada");
    }],
    ["escala-instalar", "escala/", async (p) => {
      await p.locator("#instalar").click();
      await p.getByText("tela inicial").first().waitFor();
      const m = await p.evaluate(async () => (await fetch("manifest.webmanifest")).json());
      if (m.name !== "Vetorial Escala Inteligente" || m.icons.length < 3) throw new Error("manifesto errado");
      for (const i of m.icons) if (!(await p.evaluate(async (src) => (await fetch(src)).ok, i.src))) throw new Error("falta o ícone " + i.src);
    }],
    ["escala-link-da-equipe", "escala/?e=abc123", async (p) => {
      if (await p.locator('[name="codigo"]').isVisible()) throw new Error("pelo link da equipe o código não precisa aparecer");
      if (!(await p.locator('#f-entrar button').isVisible())) throw new Error("falta o botão Entrar");
    }],
    ["gratis-escolha", "gratis.html", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("v")));
      for (const h of ["pdf/"]) if (!(await p.locator(`main a[href="${h}"]`).first().isVisible())) throw new Error("a página Grátis não oferece " + h);
      if ((await p.locator('.dock a[href="gratis.html"]').count()) !== 1) throw new Error("o menu de baixo do celular deveria ter Grátis levando à página gratis.html");
    }],
    ["areas-gaming", "gaming.html", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("v")));
      for (const h of ["royalhub.html", "voxix.html", "15-browser.html#gaming"]) if ((await p.locator(`main a[href="${h}"]`).count()) < 1) throw new Error("a página Gaming não leva a " + h);
      if ((await p.locator('main a[href="vyntenial.html"]').count()) !== 0) throw new Error("produto de negócio apareceu na área Gaming");
    }],
    ["velox-edicoes", "15-browser.html", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("v")));
      if (!(await p.locator("#edicoes #gaming").isVisible()) || !(await p.locator("#edicoes #pro").isVisible())) throw new Error("as duas edições do 15 Browser não aparecem");
    }],
    ["ferramentas-link-ok", "vitrine/#ferramentas", async (p) => {
      await p.evaluate(() => { document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel", "v")); localStorage.setItem("ferramentas.token", "token-de-teste"); });
      const meu = { codigo: "abc234", curto: "https://v.test/l/abc234", destino: "https://minhaloja.com.br/promocao-do-mes-com-um-endereco-bem-comprido-para-testar", criado: 1, cliques: 7, ultimoClique: null, ativo: true };
      let corpo = null;
      await p.route("**/links", async (r) => {
        const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,DELETE,OPTIONS" };
        const m = r.request().method();
        if (m === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
        if (m === "POST") { corpo = JSON.parse(r.request().postData() || "{}"); return r.fulfill({ status: 201, contentType: "application/json", headers: cab, body: JSON.stringify({ ok: true, link: meu }) }); }
        return r.fulfill({ status: 200, contentType: "application/json", headers: cab, body: JSON.stringify({ limite: 20, ilimitado: false, links: [meu] }) });
      });
      await p.fill("#fr-destino", "minhaloja.com.br/promocao"); await p.click("#fr-encurtar"); await ESPERA(p);
      if (!/\/l\/abc234/.test(await p.locator("#fr-curto").innerText())) throw new Error("o link curto não apareceu");
      if (!corpo || corpo.destino !== "minhaloja.com.br/promocao") throw new Error("o pedido saiu errado");
      if (!(await p.locator("#fr-lista .fr-item").count())) throw new Error("a lista de links não apareceu");
      if (!/7 cliques/.test(await p.locator("#fr-lista").innerText())) throw new Error("a contagem de cliques não apareceu");
      await p.locator("#fr-resultado").scrollIntoViewIfNeeded();
    }],
    ...["vindex", "vortex", "velox", "vyntem", "voxix", "enterprises", "gaming", "gratis", "quem-somos", "seguranca", "privacidade", "termos", "conta", "proposta", "aprender"].map((n) => pagina(n, `${n}.html`)),
    ["assinar-bloqueio", "assinar.html?motivo=teste_acabou", async (p) => {
      const t = await p.locator("body").innerText();
      if (!/Acesso bloqueado/.test(t) || !/teste grátis acabou/.test(t)) throw new Error("a tela não explicou o motivo do bloqueio");
      if (!(await p.getByRole("button", { name: "Assinar" }).isVisible()) || !(await p.getByRole("button", { name: "Sair" }).isVisible())) throw new Error("faltam as duas opções: Assinar e Sair");
    }],
    ["assinar-vencida", "assinar.html?motivo=assinatura_vencida", async (p) => {
      if (!/assinatura venceu/.test(await p.locator("body").innerText())) throw new Error("a tela não disse que a assinatura venceu");
    }],
    ["assinar-forma-de-pagamento", "assinar.html?motivo=teste_acabou", async (p) => {
      await p.route("**/id/licenca**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify({ precoCentavos: 4990, pacotes: [{ chave: "venus", precoCentavos: 4990 }] }) }));
      await p.evaluate(() => sessionStorage.setItem("vid", "teste"));
      await p.getByRole("button", { name: "Assinar" }).click(); await p.waitForTimeout(700);
      // Desde o PR #9 a tela mostra o preço no botão do plano e tem 4 formas: as 3 do mês e o plano anual da Mayvis AI.
      const formas = await p.locator(".as-forma:visible").count();
      const plano = await p.locator(".as-plano").first().innerText();
      if (formas !== 4 || !(await p.locator("#p-anual").isVisible()) || !/R\$ 49,90/.test(plano)) throw new Error("a tela de pagamento deveria ter as 3 formas do mês, o plano anual da Mayvis AI e o preço");
    }],
    ["assinar-planos-vindexial", "assinar.html?motivo=teste_acabou&app=vindex", async (p) => {
      await p.route("**/id/licenca**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify({ pacotes: [{ chave: "vindex", precoCentavos: 3490 }, { chave: "venus_vindex", precoCentavos: 4990 }] }) }));
      await p.evaluate(() => sessionStorage.setItem("vid", "teste"));
      await p.getByRole("button", { name: "Assinar" }).click(); await p.waitForTimeout(700);
      if ((await p.locator(".as-plano").count()) !== 2 || (await p.locator('.as-plano[aria-pressed="true"]').getAttribute("data-pacote")) !== "vindex") throw new Error("deveria oferecer 2 planos, com o do Vlop Clean marcado");
    }],
    ["assinar-pago", "assinar.html?pago=1", async (p) => {
      await p.route("**/id/licenca**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify({ emTeste: false, diasPagosRestantes: 30, acesso: true }) }));
      await p.evaluate(() => sessionStorage.setItem("vid", "teste"));
      await p.reload(); await p.waitForTimeout(900);
      const t = await p.locator("body").innerText();
      if (!/Obrigado por assinar/.test(t) || !/entre novamente/.test(t) || !(await p.getByRole("button", { name: "Voltar ao login" }).isVisible())) throw new Error("a confirmação não agradeceu nem pediu para entrar de novo");
    }],
    ["conta-meu-site", "conta.html?pacote=venus", async (p) => {
      const responde = (corpo) => (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(corpo) });
      await p.route("**/id/conta", responde({ usuario: { nome: "Maria", email: "um-endereco-de-email-bem-comprido@exemplo.com.br" }, licenca: { plano: "teste", testeAindaNaoComecou: true, pacotes: [{ chave: "venus_vindex", precoCentavos: 4990, precoCheioCentavos: 7000, promocao: true }] }, recuperacao: { configurada: true } }));
      await p.route("**/criador/projeto", responde({ projeto: {}, publicado: true, link: "https://venus-servidor.exemplo.workers.dev/m/cantina-da-maria-bairro-centro", situacao: { noAr: false, pausado: true, apagaEm: Date.UTC(2027, 2, 1, 12) } }));
      await p.evaluate(() => sessionStorage.setItem("vid", "teste"));
      await p.reload(); await p.waitForTimeout(900);
      if (!/pausado/.test(await p.locator("#site-estado").innerText()) || !(await p.locator("#site-abrir").isVisible())) throw new Error("a conta não mostrou o site pausado");
      if (!/ainda não começaram/.test(await p.locator("#estado").innerText())) throw new Error("a conta não avisou que o teste não começou");
      if ((await p.locator("#pacotes .plano").count()) !== 3) throw new Error("a conta deveria ter 3 planos");
      await p.locator("#meu-site").scrollIntoViewIfNeeded();
    }],
    ["conta-apagar", "conta.html", async (p) => {
      await ESPERA(p);
      await p.evaluate(() => { for (const [id, some] of [["carregando", true], ["deslogado", true], ["logado", false]]) document.getElementById(id).hidden = some; });
      await p.click("#apagar-caixa summary");
      await p.fill("#apagar-senha", "uma-senha-qualquer"); await p.fill("#apagar-palavra", "apagar"); await p.click("#apagar-botao");
      if (!/APAGAR/.test(await p.locator("#msg-apagar").innerText())) throw new Error("não pediu a palavra em maiúsculas");
      await p.locator("#apagar-botao").scrollIntoViewIfNeeded();
    }],
    ["vitrine", "vitrine/", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("on", "in", "visivel")));
      if (await p.locator("nav.abas-m, header.topo, .faixa-ig").count()) throw new Error("a Mayvis Vitrine ainda mostra o menu do site da Vetorial Tech");
      if (!(await p.locator(".vv-topo").isVisible()) || !(await p.locator(".vv-rodape").isVisible())) throw new Error("falta o cabeçalho ou o rodapé próprios da Vitrine");
    }],
    pagina("ferramentas-redireciona", "ferramentas.html"),
    ["vetortools", "vetortools/", async (p) => {
      // O PDFácil saiu do VetorTools (decisão de 2026-12-09): a primeira aba é o PesoZero e não há aba nem iframe de PDF.
      if ((await p.locator(".tab").first().textContent()).trim() !== "PesoZero") throw new Error("a primeira aba do VetorTools deve ser o PesoZero");
      if ((await p.locator("#t-pdf, #p-pdf, iframe").count()) > 0) throw new Error("o PDFácil não deve mais ficar dentro do VetorTools");
      for (const aba of ["papel", "texto", "calc", "preco", "etiq", "racha", "senha"]) { await p.locator(`#t-${aba}`).click(); if (!(await p.locator(`#p-${aba}`).isVisible())) throw new Error("a aba " + aba + " não abriu"); }
      await p.locator("#t-peso").click();
      await ESPERA(p);
    }],
    ["vetortools-calc", "vetortools/", async (p) => {
      await p.locator("#t-calc").click();
      const conta = async (t) => p.evaluate((x) => window.__calc(x), t);
      for (const [t, r] of [["2+3×4", "14"], ["50+10%", "55"], ["sin(30)", "0,5"], ["√(16)", "4"], ["5!", "120"], ["1÷0", "erro"], ["0,1+0,2", "0,3"]]) if ((await conta(t)) !== r) throw new Error(`a calculadora errou ${t}: deu ${await conta(t)}, era ${r}`);
      await p.locator("#cc-keys .key", { hasText: /^7$/ }).click(); await p.locator("#cc-keys .key", { hasText: /^×$/ }).click(); await p.locator("#cc-keys .key", { hasText: /^6$/ }).click(); await p.locator("#cc-keys .key", { hasText: /^=$/ }).click();
      if ((await p.locator("#cc-out").textContent()).trim() !== "= 42") throw new Error("7×6 deveria dar 42 pelas teclas");
      await ESPERA(p);
    }],
    ["vetortools-preco", "vetortools/", async (p) => {
      await p.locator("#t-preco").click();
      await p.fill("#pc-custo", "35"); await p.fill("#pc-imp", "6"); await p.fill("#pc-cart", "4,5"); await p.fill("#pc-com", "5"); await p.fill("#pc-luc", "30");
      if (!/64,22/.test(await p.locator("#pc-final").textContent())) throw new Error("preço de venda errado (esperado R$ 64,22)");
      await p.fill("#pc-luc", "90"); if (!(await p.locator("#pc-warn").isVisible())) throw new Error("soma de % acima de 100 deveria avisar");
      await p.fill("#pc-luc", "30"); await p.locator('#pc-mode button[data-m="desc"]').click(); await p.fill("#pd-val", "199,90"); await p.fill("#pd-pct", "15");
      if (!/169,92/.test(await p.locator("#pd-final").textContent())) throw new Error("desconto de 15% sobre 199,90 deveria dar R$ 169,92");
      await ESPERA(p);
    }],
    ["vetortools-etiqueta", "vetortools/", async (p) => {
      await p.locator("#t-etiq").click();
      await p.fill("#et-form .item input:nth-child(1)", "Camiseta Preta M"); await p.fill("#et-form .item input:nth-child(3)", "59,9"); await p.fill("#et-form .item input:nth-child(2)", "30");
      if ((await p.evaluate(() => window.__etiquetas())) !== 30) throw new Error("deveria haver 30 etiquetas");
      if (!/2 folhas/.test(await p.locator("#et-info").textContent())) throw new Error("30 etiquetas médias (24 por folha) deveriam ocupar 2 folhas");
      await p.locator("#et-tipo button[data-t=end]").click(); await p.fill("#et-dest", "Maria Souza");
      if ((await p.evaluate(() => window.__etiquetas())) !== 1) throw new Error("etiqueta de endereço deveria ser 1");
      await ESPERA(p);
    }],
    ["vetortools-racha-senha", "vetortools/", async (p) => {
      await p.locator("#t-racha").click(); await p.fill("#rc-total", "240");
      if (!/66,00/.test(await p.locator("#rc-each").textContent())) throw new Error("240 + 10% dividido por 4 deveria dar R$ 66,00");
      await p.locator("#t-senha").click();
      const s1 = await p.evaluate(() => window.__senha()); await p.locator("#sf-new").click(); const s2 = await p.evaluate(() => window.__senha());
      if (s1.length !== 16 || s1 === s2) throw new Error("a senha deveria ter 16 caracteres e mudar a cada geração");
      await ESPERA(p);
    }],
    ...["Hoje", "Escala", "Equipe", "Relatórios", "Mais", "Regras", "Importar", "Alertas"].map((aba) => [`escala-${aba.toLowerCase()}`, "escala/", async (p) => {
      await escalaComoCoordenador(p);
      if (["Regras", "Importar", "Alertas"].includes(aba)) { await p.locator('nav [data-tab="Mais"]').click(); await p.locator(`#app [data-tab="${aba}"]`).click(); }
      else await p.locator(`nav [data-tab="${aba}"]`).click();
      if (aba === "Importar") { await p.locator('[data-act="read"]').click(); await p.locator('[data-act="use"]').waitFor(); }
      await ESPERA(p);
    }]),
    ...["dia", "mes"].map((modo) => [`escala-colaborador-${modo}`, "escala/", async (p) => {
      await escalaComoColaborador(p);
      await p.locator(`nav [data-modo="${modo}"]`).click();
      if (modo === "mes" && !(await p.getByText(/^16\/\d\d a 15\/\d\d\//).isVisible())) throw new Error("o mês do colaborador deveria ir do dia 16 ao dia 15");
      if ((await p.getByText("Você").count()) < 1) throw new Error("o colaborador precisa se achar na escala");
    }]),,
    ["mayvis-ai-regra-e-planos", "mayvis-ai.html", async (p) => {
      await p.evaluate(() => document.querySelectorAll(".rev").forEach((e) => e.classList.add("v")));
      // innerText ignora dúvida fechada: abre todas antes de ler.
      await p.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
      const texto = await p.locator("body").innerText();
      if (!/Mayvis sugere, você confere e envia/.test(texto)) throw new Error("falta a regra permanente no topo da página da Mayvis AI");
      if (!/responde sozinha no WhatsApp/.test(texto) || !/Ainda não/.test(texto)) throw new Error("a página precisa dizer que ainda não há resposta automática no WhatsApp");
      for (const preco of ["R$ 49,90", "R$ 69,90", "R$ 34,90", "R$ 499"]) if (!texto.includes(preco)) throw new Error("falta o preço vigente na página da Mayvis AI: " + preco);
      const cta = await p.locator('a.ir-conta[data-pacote="venus"]').first().getAttribute("href");
      if (!/conta\.html%3Fpacote%3Dvenus/.test(cta || "")) throw new Error("o botão principal não leva à conta com o pacote da Mayvis AI: " + cta);
    }],
    ["vindex-faixa-pdf", "vlop-clean.html", async (p) => {
      const f = p.locator("a.vv-faixa"); await f.scrollIntoViewIfNeeded();
      if (!(await f.isVisible())) throw new Error("a faixa do PDFácil não aparece na página do Vlop Clean");
      if (!/pdf\/$/.test(await f.getAttribute("href"))) throw new Error("a faixa do PDF aponta para o lugar errado");
    }],
  ],
};
