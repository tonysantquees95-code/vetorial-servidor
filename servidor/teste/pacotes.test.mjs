import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { registrarLoja } from "../src/loja/lojas.js";
import { ANUAL, PACOTES, PROMO, appsLiberados, estadoDaAssinatura, iniciarCobranca, confirmarPagamento, pacoteDe, precoDoPacote } from "../src/loja/assinatura.js";

process.removeAllListeners("warning");
const DIA = 86_400_000;
const mk = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123", MERCADOPAGO_ACCESS_TOKEN: "TEST-x" });

test("preços dos pacotes e pacote desconhecido vira Mayvis AI", () => {
  assert.equal(PACOTES.venus.centavos, 4990);
  assert.equal(PACOTES.venus_vindex.centavos, 6990);
  assert.equal(PACOTES.venus_vortex.centavos, 7000);
  assert.equal(PACOTES.completo.centavos, 10000);
  assert.equal(pacoteDe("inventado"), "venus");
  assert.equal(pacoteDe("__proto__"), "venus");
});

test("o RoyalHub é grátis sempre; o Vlop Clean só no teste ou no pacote pago", () => {
  const agora = 1_800_000_000_000;
  assert.deepEqual(appsLiberados({ trial_fim: agora + DIA, ativo_ate: 0 }, agora), { vindex: true, vortex: true, vyntem: true });
  assert.deepEqual(appsLiberados({ trial_fim: agora - DIA, ativo_ate: 0 }, agora), { vindex: false, vortex: true, vyntem: true });
  assert.deepEqual(appsLiberados({ trial_fim: 0, ativo_ate: agora + DIA, pacote: "venus" }, agora), { vindex: false, vortex: true, vyntem: true });
  assert.deepEqual(appsLiberados({ trial_fim: 0, ativo_ate: agora + DIA, pacote: "venus_vindex" }, agora), { vindex: true, vortex: true, vyntem: true });
  assert.deepEqual(appsLiberados({ trial_fim: 0, ativo_ate: agora + DIA, pacote: "completo" }, agora), { vindex: true, vortex: true, vyntem: true });
  assert.deepEqual(appsLiberados({ plano: "dono", trial_fim: 0, ativo_ate: 0 }, agora), { vindex: true, vortex: true, vyntem: true });
});

test("cobrança recorrente usa o valor do pacote e guarda o pacote no pagamento", async () => {
  const env = mk();
  env.PROMO_FIM = "2020-01-01T00:00:00Z"; // promoção encerrada: valem os preços normais
  const l = await registrarLoja(env, { nome: "Loja" });
  const antes = globalThis.fetch;
  const corpos = [];
  globalThis.fetch = async (url, op) => { corpos.push(JSON.parse(op.body)); return new Response(JSON.stringify({ init_point: "https://mp.exemplo/assinar" }), { status: 201 }); };
  try {
    const loja = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first();
    const c = await iniciarCobranca(env, loja, "mercadopago", "https://v.test", Date.now(), "venus_vindex");
    assert.equal(corpos[0].auto_recurring.transaction_amount, 69.9);
    assert.equal(c.valorCentavos, 6990);
    assert.equal(c.pacote, "venus_vindex");
    const p = await env.DB.prepare("SELECT pacote, valor_centavos FROM pagamentos WHERE id = ?").bind(c.id).first();
    assert.equal(p.pacote, "venus_vindex");
    // pagamento menor que o do pacote não vale
    assert.equal(await confirmarPagamento(env, c.id, 4990, "x1"), false);
    const padrao = await iniciarCobranca(env, loja, "mercadopago", "https://v.test");
    assert.equal(padrao.pacote, "venus");
    assert.equal(corpos[1].auto_recurring.transaction_amount, 49.9);
  } finally { globalThis.fetch = antes; }
  const e = await estadoDaAssinatura(env, await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first());
  assert.deepEqual(e.pacotes.map((p) => p.chave), ["venus", "venus_vindex", "vindex"]); // o RoyalHub saiu das vendas
  assert.deepEqual(e.apps, { vindex: true, vortex: true, vyntem: true });
});

test("plano anual: R$ 499 por 365 dias, só para a Mayvis AI, sem renovar sozinho", async () => {
  const env = mk();
  const l = await registrarLoja(env, { nome: "Loja anual" });
  const loja = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first();
  const antes = globalThis.fetch;
  const corpos = [];
  globalThis.fetch = async (url, op) => { corpos.push({ url, corpo: JSON.parse(op.body) }); return new Response(JSON.stringify({ init_point: "https://mp.exemplo/pagar" }), { status: 201 }); };
  try {
    assert.equal(ANUAL.centavos, 49900);
    await assert.rejects(() => iniciarCobranca(env, loja, "mercadopago", "https://v.test", Date.now(), "completo", "", "anual"), /só para a Mayvis AI/);
    const c = await iniciarCobranca(env, loja, "mercadopago", "https://v.test", Date.now(), "venus", "", "anual");
    assert.ok(c.id.startsWith("anu_"));
    assert.equal(c.valorCentavos, 49900);
    // pagamento único (preferência), sem cartão de crédito e sem recorrência
    assert.equal(corpos[0].url, "https://api.mercadopago.com/checkout/preferences");
    assert.equal(corpos[0].corpo.items[0].unit_price, 499);
    assert.match(corpos[0].corpo.items[0].title, /365 dias/);
    assert.ok(corpos[0].corpo.payment_methods.excluded_payment_types.some((t) => t.id === "credit_card"));
    // menos do que R$ 499 não vale
    assert.equal(await confirmarPagamento(env, c.id, 4990, "a1"), false);
    // quem já teve o acesso liberado antes (2FA feito) ganha 365 dias na hora, somados ao que restava
    const agora = Date.now();
    await env.DB.prepare("UPDATE lojas SET ativo_ate = ? WHERE id = ?").bind(agora + 10 * DIA, l.id).run();
    assert.equal(await confirmarPagamento(env, c.id, 49900, "a2", agora), true);
    const depois = await env.DB.prepare("SELECT ativo_ate FROM lojas WHERE id = ?").bind(l.id).first();
    assert.equal(depois.ativo_ate, agora + 375 * DIA);
    const e = await estadoDaAssinatura(env, await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first());
    assert.equal(e.anual.precoCentavos, 49900);
    assert.equal(e.anual.economiaCentavos, 9980);
  } finally { globalThis.fetch = antes; }
});

import { escolherVersao } from "../src/atualizacao.js";
test("atualização: escolhe a maior versão certa de cada app", () => {
  const lista = [
    { tag_name: "1.10", assets: [{ name: "Vindex.apk" }, { name: "VindexSetup.exe" }] },
    { tag_name: "1.12", assets: [{ name: "Vindex.apk" }, { name: "VindexSetup.exe" }] },
    { tag_name: "1.13", draft: true, assets: [{ name: "Vindex.apk" }] },
    { tag_name: "1.11", assets: [{ name: "Vindex.apk" }] },
    { tag_name: "win-1.7", assets: [{ name: "VenusSetup.exe" }] },
    { tag_name: "robo-1.3", assets: [{ name: "VenusRobo.apk" }] },
  ];
  assert.equal(escolherVersao(lista, "vindex-android").numero, 12);
  assert.equal(escolherVersao(lista, "vindex-windows").numero, 12);
  // sem o .deb na publicação, a versão não serve para Linux
  assert.equal(escolherVersao(lista, "vindex-linux"), null);
  assert.equal(escolherVersao([{ tag_name: "1.107", assets: [{ name: "Vindex.deb" }] }], "vindex-linux").numero, 107);
  assert.equal(escolherVersao([{ tag_name: "1.28", assets: [{ name: "VynxOS.deb" }] }], "vynx-linux").numero, 28);
  // VibeMusic Hub: semver (v0.1.2/v0.2.0) e legado v1.N (= 1.N.0) no mesmo inteiro comparável
  const vm = [
    { tag_name: "v0.1.2", assets: [{ name: "vibemusic-hub.deb" }, { name: "vibemusic-hub.AppImage" }] },
    { tag_name: "v0.2.0", draft: true, assets: [{ name: "vibemusic-hub.deb" }] },
    { tag_name: "v0.10.0", assets: [{ name: "vibemusic-hub_0.10.0_amd64.deb" }, { name: "vibemusic-hub-0.10.0.x86_64.rpm" }] },
  ];
  assert.equal(escolherVersao(vm, "vibemusic-linux").numero, 10000); // 0.10.0 > 0.1.2, rascunho fora
  assert.equal(escolherVersao(vm, "vibemusic-linux").r.tag_name, "v0.10.0");
  assert.equal(escolherVersao(vm, "vibemusic-appimage").numero, 1002); // só a 0.1.2 tem AppImage
  assert.equal(escolherVersao(vm, "vibemusic-rpm").numero, 10000);
  assert.equal(escolherVersao(vm.slice(0, 1), "vibemusic-rpm"), null); // sem .rpm na versão, sem download
  const legado = [{ tag_name: "v1.3", assets: [{ name: "vibemusic-hub.deb" }, { name: "vibemusic-hub.AppImage" }] }, ...vm];
  assert.equal(escolherVersao(legado, "vibemusic-linux").numero, 1003000); // v1.3 = 1.3.0, acima de 0.10.0
  assert.equal(escolherVersao([{ tag_name: "v2.0.1", assets: [{ name: "vibemusic-hub.deb" }] }, ...legado], "vibemusic-linux").r.tag_name, "v2.0.1");
  assert.equal(escolherVersao([{ tag_name: "v0.2", assets: [{ name: "vibemusic-hub.deb" }] }], "vibemusic-linux"), null); // v0.N não é formato aceito
  assert.equal(escolherVersao(lista, "windows").numero, 7);
  assert.equal(escolherVersao(lista, "robo").numero, 3);
  assert.equal(escolherVersao(lista, "venus").numero, 12); // 1.N sem filtro de arquivo extra: pega o APK
  assert.equal(escolherVersao(lista, "inexistente"), null);
  assert.equal(escolherVersao(lista, "__proto__"), null);
});

import { acessoLiberado } from "../src/loja/lojas.js";
test("RoyalHub e Vlop Clean vendidos sozinhos: liberam só o app, não a Mayvis AI", () => {
  const agora = 1_800_000_000_000;
  assert.equal(PACOTES.vortex.centavos, 2490);
  assert.equal(PACOTES.vindex_vortex.centavos, 5000);
  assert.deepEqual(appsLiberados({ trial_fim: 0, ativo_ate: agora + DIA, pacote: "vortex" }, agora), { vindex: false, vortex: true, vyntem: true });
  assert.deepEqual(appsLiberados({ trial_fim: 0, ativo_ate: agora + DIA, pacote: "vindex_vortex" }, agora), { vindex: true, vortex: true, vyntem: true });
  assert.equal(acessoLiberado({ trial_fim: 0, ativo_ate: agora + DIA, pacote: "vortex" }, agora), false);
  assert.equal(acessoLiberado({ trial_fim: 0, ativo_ate: agora + DIA, pacote: "venus_vortex" }, agora), true);
  assert.equal(acessoLiberado({ trial_fim: agora + DIA, ativo_ate: 0, pacote: "vortex" }, agora), true);
});

test("Mercado Pago: erro de conta de teste misturada com real vira explicação clara", async () => {
  const env = mk();
  const l = await registrarLoja(env, { nome: "Loja" });
  const antes = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ message: "Both payer and collector must be real or test users" }), { status: 400 });
  try {
    const loja = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first();
    await assert.rejects(() => iniciarCobranca(env, loja, "mercadopago", "https://v.test"), (e) => e.codigo === "mp_teste_e_real" || /PRODUÇÃO/.test(e.message));
  } finally { globalThis.fetch = antes; }
});

test("Pix/débito avulso: cria preferência só com Pix e débito; a 1ª vez já libera 30 dias e as seguintes somam mais 30 dias", async () => {
  const env = mk();
  env.PROMO_FIM = "2020-01-01T00:00:00Z";
  const l = await registrarLoja(env, { nome: "Loja" });
  const antes = globalThis.fetch;
  const pedidos = [];
  globalThis.fetch = async (url, op) => { pedidos.push({ url, corpo: JSON.parse(op.body) }); return new Response(JSON.stringify({ init_point: "https://mp.exemplo/pagar" }), { status: 201 }); };
  try {
    const loja = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first();
    const c = await iniciarCobranca(env, loja, "mercadopago", "https://v.test", Date.now(), "venus_vindex", "a@b.com", "avulso");
    assert.match(c.id, /^avu_/);
    assert.equal(c.forma, "avulso");
    assert.match(pedidos[0].url, /checkout\/preferences$/);
    assert.equal(pedidos[0].corpo.items[0].unit_price, 69.9);
    const excluidos = pedidos[0].corpo.payment_methods.excluded_payment_types.map((x) => x.id);
    assert.ok(excluidos.includes("credit_card") && !excluidos.includes("pix"));
    // primeira vez: o pagamento conferido na API já libera os 30 dias, sem código
    assert.equal(await confirmarPagamento(env, c.id, 6990, "p1"), true);
    assert.equal((await env.DB.prepare("SELECT status FROM pagamentos WHERE id = ?").bind(c.id).first()).status, "liberado");
    assert.ok((await env.DB.prepare("SELECT ativo_ate FROM lojas WHERE id = ?").bind(l.id).first()).ativo_ate > Date.now() + 29 * 86_400_000);
    // já liberada antes (ativo_ate): o próximo avulso soma 30 dias sozinho
    const agora = Date.now();
    await env.DB.prepare("UPDATE lojas SET ativo_ate = ? WHERE id = ?").bind(agora + 86_400_000, l.id).run();
    const loja2 = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first();
    const c2 = await iniciarCobranca(env, loja2, "mercadopago", "https://v.test", agora, "venus", "a@b.com", "avulso");
    assert.equal(await confirmarPagamento(env, c2.id, 4990, "p2", agora), true);
    const depois = await env.DB.prepare("SELECT ativo_ate, pacote FROM lojas WHERE id = ?").bind(l.id).first();
    assert.equal(depois.ativo_ate, agora + 86_400_000 + 30 * 86_400_000);
    assert.equal((await env.DB.prepare("SELECT status FROM pagamentos WHERE id = ?").bind(c2.id).first()).status, "liberado");
    // o mesmo aviso de novo não soma duas vezes
    assert.equal(await confirmarPagamento(env, c2.id, 4990, "p2", agora), true);
    assert.equal((await env.DB.prepare("SELECT ativo_ate FROM lojas WHERE id = ?").bind(l.id).first()).ativo_ate, depois.ativo_ate);
  } finally { globalThis.fetch = antes; }
});

test("promoção de lançamento: suíte a R$ 49,90 com 6 cobranças, preço travado por 6 meses para quem assinou, normal depois", async () => {
  const env = mk();
  const fim = Date.parse("2026-12-16T23:59:59-03:00");
  const dentro = fim - 10 * DIA;
  const l = await registrarLoja(env, { nome: "Loja" });
  const outra = await registrarLoja(env, { nome: "Outra" });
  const antes = globalThis.fetch;
  const corpos = [];
  globalThis.fetch = async (url, op) => { corpos.push(JSON.parse(op.body)); return new Response(JSON.stringify({ init_point: "https://mp.exemplo/x" }), { status: 201 }); };
  try {
    const loja = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first();
    // dentro da promoção: a suíte custa 49,90, os outros pacotes seguem normais
    assert.deepEqual((({ centavos, promo }) => ({ centavos, promo }))(await precoDoPacote(env, loja, "venus_vindex", dentro)), { centavos: 4990, promo: true });
    assert.equal((await precoDoPacote(env, loja, "vindex", dentro)).centavos, 3490);
    const c = await iniciarCobranca(env, loja, "mercadopago", "https://v.test", dentro, "venus_vindex", "a@b.com");
    assert.equal(corpos[0].auto_recurring.transaction_amount, 49.9);
    assert.equal(corpos[0].auto_recurring.repetitions, PROMO.meses);
    assert.equal(c.valorCentavos, 4990);
    // o estado mostra o preço de promoção e o preço cheio
    const e = await estadoDaAssinatura(env, loja, dentro);
    assert.equal(e.promocao.meses, 6);
    assert.deepEqual(e.pacotes.find((p) => p.chave === "venus_vindex"), { chave: "venus_vindex", nome: "Mayvis AI + Vlop Clean", precoCentavos: 4990, precoCheioCentavos: 6990, promocao: true });
    // pagou durante a promoção: depois do fim, o preço continua 49,90 por 6 meses
    await confirmarPagamento(env, c.id, 4990, "m1", dentro);
    const depois = fim + 20 * DIA;
    assert.equal((await precoDoPacote(env, loja, "venus_vindex", depois)).centavos, 4990);
    assert.equal((await precoDoPacote(env, loja, "venus_vindex", depois)).promo, true);
    // passados os 6 meses do primeiro pagamento: preço normal
    assert.equal((await precoDoPacote(env, loja, "venus_vindex", dentro + 200 * DIA)).centavos, 6990);
    // quem nunca assinou na promoção paga o preço normal depois do fim
    const lojaOutra = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(outra.id).first();
    assert.equal((await precoDoPacote(env, lojaOutra, "venus_vindex", depois)).centavos, 6990);
    assert.equal((await estadoDaAssinatura(env, lojaOutra, depois)).promocao, null);
  } finally { globalThis.fetch = antes; }
});

test("RoyalHub fora das vendas: pedido antigo vira o equivalente e quem travou o preço na suíte antiga não perde", async () => {
  const env = mk();
  const fim = Date.parse("2026-12-16T23:59:59-03:00");
  const l = await registrarLoja(env, { nome: "Antiga" });
  const loja = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(l.id).first();
  const antes = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ init_point: "https://mp.exemplo/x" }), { status: 201 });
  try {
    for (const [pedido, vira] of [["completo", "venus_vindex"], ["venus_vortex", "venus"], ["vindex_vortex", "vindex"]]) {
      assert.equal((await iniciarCobranca(env, loja, "mercadopago", "https://v.test", fim + 400 * DIA, pedido, "a@b.com")).pacote, vira);
    }
    await assert.rejects(() => iniciarCobranca(env, loja, "mercadopago", "https://v.test", fim, "vortex", "a@b.com"), /grátis/);
  } finally { globalThis.fetch = antes; }
  await env.DB.prepare("INSERT INTO pagamentos (id, loja, gateway, valor_centavos, status, criado, atualizado, pacote) VALUES ('velho', ?, 'mercadopago', 4990, 'liberado', ?, ?, 'completo')").bind(l.id, fim - DIA, fim - DIA).run();
  assert.equal((await precoDoPacote(env, loja, "venus_vindex", fim + 30 * DIA)).centavos, 4990);
});
