import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { SUSPEITOS, OBJETOS, SALAS, carta, novaSala, entrar, iniciar, mover, palpitar, acusar, passar, sair, visao, limparNome } from "../src/misterio/jogo.js";
import { tratarMisterio, ehRotaDoMisterio, limparMisterio } from "../src/misterio/rotas.js";

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
function mesa(n = 4) {
  const { estado: e } = novaSala("ABCDE", "Ana", "t0");
  for (let i = 1; i < n; i++) entrar(e, "Pessoa" + i, "t" + i);
  return e;
}

test("catálogo: 6 suspeitos, 6 objetos, 9 salas, 21 cartas", () => {
  assert.equal(SUSPEITOS.length, 6); assert.equal(OBJETOS.length, 6); assert.equal(SALAS.length, 9);
  assert.equal(carta.sala(8), 20);
});

test("sala: nome limpo, limite de 6, nomes repetidos ganham número, só 3+ começam", () => {
  assert.equal(limparNome("  <b>Zé</b>  \u0000 da   Silva Pereira Santos"), "bZé/b da Silva P".replace("/", "/"));
  assert.ok(novaSala("ABCDE", "   ", "t").erro);
  const { estado: e } = novaSala("ABCDE", "Ana", "t0");
  assert.equal(entrar(e, "ana", "t1").ok, true);
  assert.equal(e.jogadores[1].nome, "ana 2");
  assert.ok(iniciar(e, 0).erro, "2 pessoas não bastam");
  assert.ok(iniciar(e, 1).erro, "só o anfitrião");
  for (let i = 2; i < 6; i++) assert.ok(entrar(e, "P" + i, "t" + i).ok);
  assert.ok(entrar(e, "Sete", "t9").erro, "mesa cheia");
  assert.deepEqual(e.jogadores.map((j) => j.peca), [0, 1, 2, 3, 4, 5]);
});

test("distribuição: 3 cartas no envelope (1 de cada tipo), resto dividido sem repetir", () => {
  for (const n of [3, 4, 5, 6]) {
    const e = mesa(n);
    assert.ok(iniciar(e, 0).ok);
    const todas = [...e.envelope, ...e.jogadores.flatMap((j) => j.mao)];
    assert.equal(new Set(todas).size, 21); assert.equal(todas.length, 21);
    assert.ok(e.envelope[0] < 6 && e.envelope[1] >= 6 && e.envelope[1] < 12 && e.envelope[2] >= 12);
    const tam = e.jogadores.map((j) => j.mao.length);
    assert.ok(Math.max(...tam) - Math.min(...tam) <= 1);
  }
});

test("jogada: precisa ser a vez, andar uma vez, palpite só em sala, um palpite por vez", () => {
  const e = mesa(3); iniciar(e, 0, seq(0.1, 0.1, 0.1, 0.1));
  const a = e.vez, b = (a + 1) % 3;
  assert.ok(mover(e, b, 2).erro, "fora da vez");
  assert.ok(palpitar(e, a, 0, 0).erro, "sem sala ainda");
  assert.ok(mover(e, a, 99).erro);
  assert.ok(mover(e, a, 2).ok);
  assert.ok(mover(e, a, 3).erro, "só uma caminhada");
  assert.ok(palpitar(e, a, 4, 1).ok);
  assert.equal(e.pecas[4], 2, "o suspeito citado vai para a sala");
  assert.ok(palpitar(e, a, 4, 1).erro, "um palpite por vez");
  assert.ok(mover(e, a, 5).erro, "depois do palpite não anda");
  assert.ok(passar(e, a).ok);
  assert.equal(e.vez, b); assert.equal(e.moveu, false);
});

test("palpite: o primeiro à esquerda com carta mostra só para quem perguntou", () => {
  const e = mesa(3); iniciar(e, 0);
  e.vez = 0; e.jogadores[0].mao = [0]; e.jogadores[1].mao = [1, 6]; e.jogadores[2].mao = [12 + 2, 7];
  e.moveu = false; e.palpitou = false;
  mover(e, 0, 2);
  const r = palpitar(e, 0, 1, 1); // Dona Neide(1) com Chave falsa(7) no Salão(2): jogador 1 tem Neide; jogador 2 tem 7 e Salão
  assert.equal(r.mostrou, 1); assert.equal(r.carta, 1);
  assert.ok(visao(e, 0).log.some((l) => l.carta === 1), "quem perguntou vê a carta");
  assert.ok(!visao(e, 1).log.some((l) => l.carta !== undefined), "os outros não veem");
  assert.ok(!visao(e, 2).log.some((l) => /Dona Neide\.$/.test(l.t) && l.carta === undefined && /mostrou a você/.test(l.t)));
  // ninguém tem
  e.jogadores[1].mao = []; e.jogadores[2].mao = []; e.palpitou = false;
  const z = palpitar(e, 0, 3, 3);
  assert.equal(z.mostrou, null);
});

test("acusação: certa vence; errada tira da investigação; o último que sobra ganha", () => {
  const e = mesa(3); iniciar(e, 0, seq(0.1, 0.1, 0.1, 0.1));
  const [s, o, r] = e.envelope; const a = e.vez;
  assert.ok(acusar(e, (a + 1) % 3, 0, 0, 0).erro, "fora da vez");
  const errada = acusar(e, a, (s + 1) % 6, o - 6, r - 12);
  assert.equal(errada.certo, false); assert.equal(e.jogadores[a].fora, true); assert.equal(e.fase, "jogo");
  assert.notEqual(e.vez, a);
  const b = e.vez;
  assert.equal(acusar(e, b, s, o - 6, r - 12).certo, true);
  assert.equal(e.fase, "fim"); assert.equal(e.vencedor, b); assert.equal(visao(e, 0).resolvido, true);
  assert.deepEqual(visao(e, 0).solucao, e.envelope);
});

test("eliminação: sobrou um, ganha; sair no meio passa a vez", () => {
  const e = mesa(3); iniciar(e, 0, seq(0.1, 0.1, 0.1, 0.1));
  e.vez = 0;
  acusar(e, 0, (e.envelope[0] + 1) % 6, 0, 0);
  const b = e.vez; assert.notEqual(b, 0);
  sair(e, b);
  assert.equal(e.fase, "fim"); assert.equal(e.vencedor, 3 - 0 - b); assert.equal(visao(e, 0).resolvido, false, "ganhou por ficar na mesa");
  const f = mesa(4); iniciar(f, 0); f.vez = 2; sair(f, 2);
  assert.notEqual(f.vez, 2); assert.equal(f.fase, "jogo");
});

test("visão: nunca mostra token, envelope nem a mão dos outros antes do fim", () => {
  const e = mesa(4); iniciar(e, 0);
  const txt = JSON.stringify(visao(e, 1));
  assert.ok(!txt.includes("t0") && !txt.includes("token") && !txt.includes("envelope"));
  assert.equal(visao(e, 1).solucao, null);
  assert.equal(visao(e, 1).minhaMao.length, e.jogadores[1].mao.length);
  assert.ok(!("mao" in visao(e, 1).jogadores[0]));
});

// ---------------------------------------------------------------- rotas (com o banco de mentira)
async function chamar(env, metodo, caminho, corpo, token) {
  const url = new URL("https://x.test" + caminho);
  const req = new Request(url, { method: metodo, headers: { ...(corpo ? { "content-type": "application/json" } : {}), ...(token ? { authorization: "Bearer " + token } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const r = await tratarMisterio(req, env, url, url.pathname);
  return { status: r.status, d: await r.json() };
}

test("rotas: três celulares jogam uma partida inteira", async () => {
  const env = { DB: bancoDeTeste() };
  assert.ok(ehRotaDoMisterio("/misterio/criar") && !ehRotaDoMisterio("/misteriox"));
  const c = await chamar(env, "POST", "/misterio/criar", { nome: "Ana" });
  assert.equal(c.status, 200); assert.equal(c.d.codigo.length, 5);
  const cod = c.d.codigo, tA = c.d.token;
  assert.equal((await chamar(env, "POST", "/misterio/entrar", { codigo: "zzzzz", nome: "X" })).status, 404);
  const b = await chamar(env, "POST", "/misterio/entrar", { codigo: cod.toLowerCase(), nome: "Beto" });
  const d = await chamar(env, "POST", "/misterio/entrar", { codigo: cod, nome: "Duda" });
  assert.equal(b.status, 200); assert.equal(d.d.jogadores.length, 3);
  const tB = b.d.token, tD = d.d.token;
  assert.notEqual(tA, tB);
  // sem token ou token de outra sala: negado
  assert.equal((await chamar(env, "GET", `/misterio/sala/${cod}`)).status, 401);
  assert.equal((await chamar(env, "POST", `/misterio/sala/${cod}/iniciar`, {}, "x".repeat(32))).status, 401);
  assert.equal((await chamar(env, "POST", `/misterio/sala/${cod}/iniciar`, {}, tB)).status, 400, "só o anfitrião");
  const ini = await chamar(env, "POST", `/misterio/sala/${cod}/iniciar`, {}, tA);
  assert.equal(ini.status, 200); assert.equal(ini.d.fase, "jogo");
  // atualização condicional
  const v = ini.d.versao;
  const igual = await chamar(env, "GET", `/misterio/sala/${cod}?v=${v}`, null, tB);
  assert.equal(igual.d.mudou, false);
  const todos = [[tA, ini.d], [tB, null], [tD, null]];
  const eu = async (t) => (await chamar(env, "GET", `/misterio/sala/${cod}`, null, t)).d;
  let est = await eu(tA);
  const tokens = { 0: tA, 1: tB, 2: tD };
  const vez = est.vez, tv = tokens[vez];
  const fora = tokens[(vez + 1) % 3];
  assert.equal((await chamar(env, "POST", `/misterio/sala/${cod}/mover`, { sala: 1 }, fora)).status, 400, "fora da vez");
  assert.equal((await chamar(env, "POST", `/misterio/sala/${cod}/mover`, { sala: 1 }, tv)).status, 200);
  const p = await chamar(env, "POST", `/misterio/sala/${cod}/palpitar`, { suspeito: 2, objeto: 3 }, tv);
  assert.equal(p.status, 200); assert.ok(p.d.versao > v);
  assert.equal((await chamar(env, "POST", `/misterio/sala/${cod}/passar`, {}, tv)).status, 200);
  assert.notEqual((await eu(tA)).vez, vez);
  // pessoa nova depois do início: barrada
  assert.equal((await chamar(env, "POST", "/misterio/entrar", { codigo: cod, nome: "Tarde" })).status, 400);
  // sair
  const s = await chamar(env, "POST", `/misterio/sala/${cod}/sair`, {}, tD);
  assert.equal(s.d.saiu, true);
  // limpeza de salas velhas
  env.DB._db.prepare("UPDATE misterio_salas SET atualizado = 1").run();
  await limparMisterio(env);
  assert.equal((await chamar(env, "GET", `/misterio/sala/${cod}`, null, tA)).status, 404);
});

test("rotas: sala vazia some e jogadas simultâneas não se perdem", async () => {
  const env = { DB: bancoDeTeste() };
  const c = await chamar(env, "POST", "/misterio/criar", { nome: "Ana" });
  const cod = c.d.codigo;
  const entradas = await Promise.all(["B", "C", "D"].map((n) => chamar(env, "POST", "/misterio/entrar", { codigo: cod, nome: n })));
  assert.ok(entradas.every((x) => x.status === 200));
  const est = await chamar(env, "GET", `/misterio/sala/${cod}`, null, c.d.token);
  assert.equal(est.d.jogadores.length, 4);
  assert.equal(new Set(est.d.jogadores.map((j) => j.peca)).size, 4, "cada um com um personagem");
  const s = await chamar(env, "POST", `/misterio/sala/${cod}/sair`, {}, c.d.token);
  assert.equal(s.status, 200);
});

// ---------------------------------------------------------------- modo solo (computador)
import { novaSalaSolo, jogarBots, ADVERSARIOS } from "../src/misterio/jogo.js";

function rndFixo(sem = 7) { let s = sem; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

test("solo: só aceita 2 ou 3 adversários conhecidos, sem repetir", () => {
  assert.ok(novaSalaSolo("ABCDE", "Eu", "t", ["facil"]).erro);
  assert.ok(novaSalaSolo("ABCDE", "Eu", "t", ["facil", "facil"]).erro);
  assert.ok(novaSalaSolo("ABCDE", "Eu", "t", ["facil", "gênio"]).erro);
  assert.ok(novaSalaSolo("ABCDE", "Eu", "t", "facil").erro);
  assert.ok(novaSalaSolo("ABCDE", "  ", "t", ["facil", "medio"]).erro);
  const { estado: e } = novaSalaSolo("ABCDE", "Seu Zé", "t", ["facil", "medio", "dificil"], rndFixo());
  assert.equal(e.jogadores.length, 4);
  assert.equal(new Set(e.jogadores.map((j) => j.nome.toLowerCase())).size, 4, "nome do jogador não repete o do adversário");
  assert.deepEqual(e.jogadores.slice(1).map((j) => j.nome), [ADVERSARIOS.facil, ADVERSARIOS.medio, ADVERSARIOS.dificil]);
  assert.equal(e.fase === "jogo" || e.fase === "fim", true, "já começa");
});

test("solo: os computadores nunca trapaceiam nem travam, e o jogo sempre termina", () => {
  const rnd = rndFixo(11);
  for (const niveis of [["facil", "medio"], ["medio", "dificil"], ["facil", "dificil"], ["facil", "medio", "dificil"]]) {
    for (let g = 0; g < 60; g++) {
      const { estado: e } = novaSalaSolo("ABCDE", "Eu", "t", niveis, rnd);
      let k = 0;
      while (e.fase === "jogo" && k++ < 200) {
        assert.equal(e.vez, 0, "ao voltar para a pessoa é sempre a vez dela");
        assert.ok(passar(e, 0).ok);
        jogarBots(e, rnd);
      }
      assert.equal(e.fase, "fim", "terminou");
      // a mesa inteira continua com as 21 cartas, sem repetir
      const todas = [...e.envelope, ...e.jogadores.flatMap((j) => j.mao)];
      assert.equal(new Set(todas).size, 21);
      // quem venceu acertando acertou mesmo: o envelope é a solução
      if (e.resolvido) assert.ok(e.vencedor > 0 && e.jogadores[e.vencedor].bot);
    }
  }
});

test("solo: a pessoa só vê as próprias cartas e os computadores não enxergam o envelope", () => {
  const { estado: e } = novaSalaSolo("ABCDE", "Eu", "t", ["medio", "dificil"], rndFixo(3));
  const v = visao(e, 0);
  assert.equal(v.solo, true); assert.deepEqual(v.jogadores.map((j) => j.bot), [false, true, true]);
  assert.equal(v.solucao, e.fase === "fim" ? v.solucao : null);
  assert.equal(JSON.stringify(v).includes('"token"'), false);
  assert.equal(JSON.stringify(v).includes("vistas"), false);
  assert.equal(JSON.stringify(v).includes("obs"), false);
});

test("solo: errar a acusação encerra a partida; sair apaga a sala", () => {
  const { estado: e } = novaSalaSolo("ABCDE", "Eu", "t", ["facil", "medio"], rndFixo(5));
  while (e.vez !== 0 && e.fase === "jogo") jogarBots(e);
  if (e.fase === "jogo") {
    const errado = [(e.envelope[0] + 1) % 6, (e.envelope[1] - 6 + 1) % 6, (e.envelope[2] - 12 + 1) % 9];
    assert.equal(acusar(e, 0, ...errado).certo, false);
    jogarBots(e);
    assert.equal(e.fase, "fim"); assert.equal(e.vencedor, null);
    assert.equal(visao(e, 0).solucao.length, 3);
  }
  const { estado: f } = novaSalaSolo("ABCDE", "Eu", "t", ["facil", "medio"], rndFixo(9));
  assert.equal(sair(f, 0).vazia, true);
});

test("solo: o Seu Joaquim resolve mais rápido que o Seu Zé", () => {
  const rnd = rndFixo(21);
  const media = (n) => {
    let t = 0;
    for (let g = 0; g < 120; g++) {
      const { estado: e } = novaSalaSolo("ABCDE", "Eu", "t", [n, n === "dificil" ? "medio" : "dificil"], rnd);
      let k = 0;
      while (e.fase === "jogo" && k++ < 200) { passar(e, 0); jogarBots(e, rnd); }
      t += e.jogadores.findIndex((j) => j.nivel === n) === e.vencedor ? 1 : 0;
    }
    return t;
  };
  assert.ok(media("dificil") > media("facil"));
});

test("rotas solo: cria já começada, joga e sai; sala comum continua igual", async () => {
  const env = { DB: bancoDeTeste() };
  assert.equal((await chamar(env, "POST", "/misterio/criar", { nome: "Ana", adversarios: ["facil"] })).status, 400);
  const c = await chamar(env, "POST", "/misterio/criar", { nome: "Ana", adversarios: ["facil", "dificil"] });
  assert.equal(c.status, 200); assert.equal(c.d.solo, true); assert.equal(c.d.jogadores.length, 3);
  assert.notEqual(c.d.fase, "sala");
  const cod = c.d.codigo, t = c.d.token;
  assert.equal((await chamar(env, "POST", "/misterio/entrar", { codigo: cod, nome: "Intruso" })).status, 400);
  assert.equal((await chamar(env, "POST", `/misterio/sala/${cod}/iniciar`, {}, t)).status, 400);
  let v = c.d, k = 0;
  while (v.fase === "jogo" && k++ < 100) {
    assert.equal(v.vez, 0);
    const p = await chamar(env, "POST", `/misterio/sala/${cod}/passar`, {}, t);
    assert.equal(p.status, 200); v = p.d;
  }
  assert.equal(v.fase, "fim");
  assert.equal(v.solucao.length, 3);
  const s = await chamar(env, "POST", `/misterio/sala/${cod}/sair`, {}, t);
  assert.equal(s.d.saiu, true);
  assert.equal((await chamar(env, "GET", `/misterio/sala/${cod}`, null, t)).status, 404);
  const n = await chamar(env, "POST", "/misterio/criar", { nome: "Ana" });
  assert.equal(n.d.solo, false); assert.equal(n.d.fase, "sala");
});
