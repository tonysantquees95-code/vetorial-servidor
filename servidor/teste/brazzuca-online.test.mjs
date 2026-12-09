import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { novaMesa, entrar, jogar, finalizar, sumiu, desistir, sair, revanche, frase, visao, SUMIU_MS, FRASES, JOGOS } from "../src/brazzuca/mesa.js";
import { tratarBrazzucaOnline, ehRotaDoBrazzucaOnline, limparBrazzucaOnline, apelidoValido } from "../src/brazzuca/online.js";

// ---------------------------------------------------------------- regras puras
function mesaDe(jogo) {
  const { estado: e } = novaMesa(jogo, "u1", "Ana", 7);
  entrar(e, "u2", "Beto");
  return e;
}
const velha = (e, lances) => { for (const c of lances) { const r = jogar(e, e.vez, e.lances.length, c); assert.ok(r.ok, r.erro); } };

test("mesa: só jogos com modo online, segunda pessoa começa a partida, nome repetido ganha número", () => {
  assert.ok(novaMesa("ludo", "u1", "Ana", 1).erro);
  assert.ok(["velha", "damas", "xadrez", "domino", "memoria", "viracor", "truco", "jong", "sudoku", "numeros", "caca", "paciencia", "forca"].every((j) => JOGOS[j]));
  const { estado: e } = novaMesa("velha", "u1", "  <b>Ana</b>\u0000 ", 1);
  assert.equal(e.jogadores[0].nome, "bAna/b");
  assert.equal(e.comecou, false);
  assert.ok(jogar(e, 0, 0, 4).erro, "sozinho não joga");
  assert.ok(entrar(e, "u2", "bana/b").ok);
  assert.equal(e.jogadores[1].nome, "bana/b 2");
  assert.equal(e.comecou, true);
  assert.ok(entrar(e, "u3", "Carla").erro, "mesa cheia");
  assert.equal(entrar(e, "u2", "Beto").assento, 1, "quem volta continua no lugar");
});

test("velha: vez alternada, casa ocupada, lance atrasado, trinca e empate conferidos no servidor", () => {
  const e = mesaDe("velha");
  assert.ok(jogar(e, 1, 0, 4).erro, "fora da vez");
  assert.ok(jogar(e, 0, 0, 9).erro && jogar(e, 0, 0, -1).erro && jogar(e, 0, 0, "4").erro && jogar(e, 0, 0, 1.5).erro, "casa inválida");
  assert.ok(jogar(e, 0, 0, 4).ok);
  assert.ok(jogar(e, 1, 0, 0).atrasada, "n errado = tela atrasada");
  assert.ok(jogar(e, 1, 1, 4).erro, "casa ocupada");
  const g = mesaDe("velha");
  velha(g, [0, 3, 1, 4, 2]); // s0: 0,1,2 trinca
  assert.deepEqual(g.fim, { v: 0, motivo: "trinca" });
  assert.deepEqual(g.placar, [1, 0, 0]);
  assert.ok(jogar(g, 1, 5, 8).erro, "acabou");
  const d = mesaDe("velha");
  velha(d, [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.deepEqual(d.fim, { v: -1, motivo: "velha" });
  assert.deepEqual(d.placar, [0, 0, 1]);
});

test("damas e xadrez: só a forma do lance é conferida; resultado vale quando os dois aparelhos concordam", () => {
  const e = mesaDe("damas");
  assert.ok(jogar(e, 0, 0, { f: 64, p: [1] }).erro && jogar(e, 0, 0, { f: 1, p: [] }).erro && jogar(e, 0, 0, { f: 1, p: "x" }).erro && jogar(e, 0, 0, null).erro);
  assert.ok(jogar(e, 0, 0, { f: 40, p: [33], extra: "<script>" }).ok);
  assert.deepEqual(e.lances[0].m, { f: 40, p: [33] }, "só os campos conhecidos ficam guardados");
  assert.ok(finalizar(e, 0, 5, 1).erro, "resultado inventado");
  finalizar(e, 0, 0, 1000);
  assert.equal(e.fim, null, "sozinho não encerra");
  finalizar(e, 1, 0, 1100);
  assert.deepEqual(e.fim, { v: 0, motivo: "confirmado" });
  const x = mesaDe("xadrez");
  assert.ok(jogar(x, 0, 0, { f: 52, t: 36 }).ok);
  assert.ok(jogar(x, 1, 1, { f: 12, t: 12 }).erro && jogar(x, 1, 1, { f: 12, t: 28, p: "k" }).erro);
  assert.ok(jogar(x, 1, 1, { f: 12, t: 28 }).ok);
  assert.ok(jogar(x, 0, 2, { f: 12, t: 4, p: "q" }).ok);
  finalizar(x, 0, 0, 1); finalizar(x, 1, 1, 2);
  assert.deepEqual(x.fim, { v: -1, motivo: "divergencia" }, "quem discorda vira empate, ninguém ganha na marra");
});

test("desistir, sair, sumir: vitória só depois de 90 s sem sinal do outro", () => {
  const e = mesaDe("xadrez");
  assert.ok(sumiu(e, 0, [1000, 1000], 1000 + SUMIU_MS - 1).erro);
  assert.ok(sumiu(e, 0, [1000, 1000], 1000 + SUMIU_MS).ok);
  assert.deepEqual(e.fim, { v: 0, motivo: "abandono" });
  const d = mesaDe("damas");
  assert.ok(desistir(d, 1).ok);
  assert.deepEqual(d.fim, { v: 0, motivo: "desistencia" });
  assert.equal(d.placar[0], 1);
  assert.ok(desistir(d, 0).nada, "já acabou");
  const s = novaMesa("velha", "u1", "Ana", 1).estado;
  assert.ok(sair(s, 0).vazia, "mesa que não começou some");
  const t = mesaDe("velha");
  assert.ok(sair(t, 0).ok);
  assert.deepEqual(t.fim, { v: 1, motivo: "desistencia" });
  assert.ok(sair(t, 1).vazia, "os dois saíram");
});

test("revanche: precisa dos dois, troca quem começa, zera os lances e guarda o placar", () => {
  const e = mesaDe("velha");
  assert.ok(revanche(e, 0, 9).erro, "partida ainda rolando");
  velha(e, [0, 3, 1, 4, 2]);
  revanche(e, 0, 99);
  assert.equal(e.rodada, 1);
  assert.ok(revanche(e, 1, 99).ok);
  assert.equal(e.rodada, 2); assert.equal(e.fim, null); assert.deepEqual(e.lances, []);
  assert.equal(e.primeiro, 1); assert.equal(e.vez, 1); assert.equal(e.semente, 99);
  assert.deepEqual(e.placar, [1, 0, 0]);
  assert.ok(jogar(e, 0, 0, 4).erro, "agora quem abre é o outro");
  assert.ok(jogar(e, 1, 0, 4).ok);
});

test("frases prontas: só as da lista, guarda as 10 últimas", () => {
  const e = mesaDe("velha");
  assert.ok(frase(e, 0, 99).erro && frase(e, 0, "1").erro && frase(e, 0, -1).erro);
  for (let i = 0; i < 12; i++) assert.ok(frase(e, i % 2, i % FRASES.length).ok);
  assert.equal(e.frases.length, 10);
  assert.equal(e.frases.at(-1).n, 12);
});

test("visão: nunca mostra o usuário interno", () => {
  const e = mesaDe("velha");
  const v = JSON.stringify(visao(e, 0, "ABCDE"));
  assert.ok(!v.includes("u1") && !v.includes("u2"));
  assert.deepEqual(visao(e, 1, "ABCDE").nomes, ["Ana", "Beto"]);
});

// ---------------------------------------------------------------- rotas
function ambiente() {
  return { DB: bancoDeTeste() };
}
const autenticar = async (env, req) => {
  const t = /^Bearer\s+(\S+)/.exec(req.headers.get("authorization") || "");
  if (!t) { const e = new Error("Entre de novo."); e.status = 401; throw e; }
  return { usuario: { id: t[1] }, app: "brazzuca" };
};
let relogio = 1_000_000;
async function chamar(env, quem, metodo, caminho, corpo) {
  const url = new URL("https://x" + caminho);
  const req = new Request(url, { method: metodo, headers: { authorization: quem ? "Bearer " + quem : "", ...(corpo ? { "content-type": "application/json" } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const r = await tratarBrazzucaOnline(req, env, url, url.pathname, { autenticar, agora: relogio });
  return { status: r.status, d: await r.json() };
}
async function doisAmigos(env) {
  assert.equal((await chamar(env, "ana", "PUT", "/brazzuca/online/perfil", { apelido: "Ana_Jogos" })).status, 200);
  assert.equal((await chamar(env, "beto", "PUT", "/brazzuca/online/perfil", { apelido: "Beto10" })).status, 200);
  await chamar(env, "ana", "POST", "/brazzuca/online/amigos/pedir", { apelido: "beto10" });
  assert.equal((await chamar(env, "beto", "POST", "/brazzuca/online/amigos/aceitar", { apelido: "ana_jogos" })).d.amigos, true);
}

test("rotas: reconhece só o caminho do online e exige login", async () => {
  assert.ok(ehRotaDoBrazzucaOnline("/brazzuca/online/perfil") && !ehRotaDoBrazzucaOnline("/brazzuca/") && !ehRotaDoBrazzucaOnline("/brazzucaonline"));
  const env = ambiente();
  assert.equal((await chamar(env, "", "GET", "/brazzuca/online/perfil")).status, 401);
});

test("apelido: formato, único sem diferenciar maiúscula, obrigatório para amigos e mesas", async () => {
  const env = ambiente();
  assert.equal((await chamar(env, "ana", "GET", "/brazzuca/online/amigos")).d.semApelido, true);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "velha" })).status, 409);
  for (const ruim of ["ab", "com espaço", "acento-é", "<b>x</b>", "x".repeat(17), ""]) assert.equal((await chamar(env, "ana", "PUT", "/brazzuca/online/perfil", { apelido: ruim })).status, 400, ruim);
  assert.throws(() => apelidoValido("a b"));
  assert.equal((await chamar(env, "ana", "PUT", "/brazzuca/online/perfil", { apelido: "Ana_Jogos" })).d.apelido, "Ana_Jogos");
  assert.equal((await chamar(env, "beto", "PUT", "/brazzuca/online/perfil", { apelido: "ana_jogos" })).status, 409);
  assert.equal((await chamar(env, "ana", "PUT", "/brazzuca/online/perfil", { apelido: "ANA_JOGOS" })).status, 200, "a mesma pessoa pode mudar as letras");
  assert.equal((await chamar(env, "ana", "GET", "/brazzuca/online/perfil")).d.apelido, "ANA_JOGOS");
});

test("amigos: pedido, aceitar, pedido cruzado vira amizade, recusar, remover", async () => {
  const env = ambiente();
  await chamar(env, "ana", "PUT", "/brazzuca/online/perfil", { apelido: "Ana" });
  await chamar(env, "beto", "PUT", "/brazzuca/online/perfil", { apelido: "Beto" });
  await chamar(env, "carla", "PUT", "/brazzuca/online/perfil", { apelido: "Carla" });
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/amigos/pedir", { apelido: "Ana" })).status, 400, "ninguém é amigo de si");
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/amigos/pedir", { apelido: "Ninguem" })).status, 404);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/amigos/pedir", { apelido: "beto" })).d.enviado, true);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/amigos/pedir", { apelido: "beto" })).status, 409);
  assert.deepEqual((await chamar(env, "beto", "GET", "/brazzuca/online/amigos")).d.recebidos, [{ apelido: "Ana" }]);
  assert.deepEqual((await chamar(env, "ana", "GET", "/brazzuca/online/amigos")).d.enviados, [{ apelido: "Beto" }]);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/amigos/aceitar", { apelido: "beto" })).status, 404, "quem pediu não aceita o próprio pedido");
  assert.equal((await chamar(env, "carla", "POST", "/brazzuca/online/amigos/aceitar", { apelido: "ana" })).status, 404, "terceiro não aceita");
  assert.equal((await chamar(env, "beto", "POST", "/brazzuca/online/amigos/pedir", { apelido: "ana" })).d.amigos, true, "pedido cruzado");
  const lista = (await chamar(env, "ana", "GET", "/brazzuca/online/amigos")).d;
  assert.deepEqual(lista.amigos, [{ apelido: "Beto", online: true }]);
  await chamar(env, "carla", "POST", "/brazzuca/online/amigos/pedir", { apelido: "ana" });
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/amigos/recusar", { apelido: "carla" })).status, 200);
  assert.deepEqual((await chamar(env, "carla", "GET", "/brazzuca/online/amigos")).d.enviados, []);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/amigos/remover", { apelido: "beto" })).status, 200);
  assert.deepEqual((await chamar(env, "ana", "GET", "/brazzuca/online/amigos")).d.amigos, []);
});

test("partida de velha pelo servidor: criar, convidar, entrar, jogar, trinca, revanche, frase", async () => {
  const env = ambiente();
  await doisAmigos(env);
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "velha", convidar: "beto10" })).d;
  assert.equal(c.eu, 0); assert.equal(c.comecou, false); assert.match(c.codigo, /^[A-Z2-9]{5}$/);
  const conv = (await chamar(env, "beto", "GET", "/brazzuca/online/convites")).d.convites;
  assert.deepEqual(conv, [{ codigo: c.codigo, de: "Ana_Jogos", jogo: "velha" }]);
  const e = (await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo.toLowerCase() })).d;
  assert.equal(e.eu, 1); assert.equal(e.comecou, true); assert.deepEqual(e.nomes, ["Ana_Jogos", "Beto10"]);
  assert.deepEqual((await chamar(env, "beto", "GET", "/brazzuca/online/convites")).d.convites, [], "convite some ao entrar");
  const base = `/brazzuca/online/mesa/${c.codigo}`;
  const p = (await chamar(env, "ana", "GET", base)).d;
  assert.equal(p.mudou, true); assert.equal(p.outroOnline, true);
  assert.equal((await chamar(env, "ana", "GET", `${base}?v=${p.versao}`)).d.mudou, false);
  assert.equal((await chamar(env, "beto", "POST", base + "/jogar", { n: 0, m: 0 })).status, 400, "fora da vez");
  const seq = [["ana", 0, 0], ["beto", 1, 3], ["ana", 2, 1], ["beto", 3, 4], ["ana", 4, 2]];
  let ultimo;
  for (const [q, n, m] of seq) { ultimo = await chamar(env, q, "POST", base + "/jogar", { n, m }); assert.equal(ultimo.status, 200); }
  assert.deepEqual(ultimo.d.fim, { v: 0, motivo: "trinca" });
  const atras = await chamar(env, "beto", "POST", base + "/jogar", { n: 0, m: 8 });
  assert.equal(atras.status, 400);
  assert.equal((await chamar(env, "beto", "POST", base + "/frase", { i: 0 })).status, 200);
  assert.equal((await chamar(env, "ana", "GET", base)).d.frases[0].i, 0);
  await chamar(env, "ana", "POST", base + "/revanche", {});
  const r = (await chamar(env, "beto", "POST", base + "/revanche", {})).d;
  assert.equal(r.rodada, 2); assert.equal(r.vez, 1); assert.deepEqual(r.placar, [1, 0, 0]);
});

test("convite: só para amigo, recusar apaga, e o jogo precisa ter modo online", async () => {
  const env = ambiente();
  await chamar(env, "ana", "PUT", "/brazzuca/online/perfil", { apelido: "Ana" });
  await chamar(env, "beto", "PUT", "/brazzuca/online/perfil", { apelido: "Beto" });
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "damas", convidar: "Beto" })).status, 400, "não são amigos");
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "ludo" })).status, 400);
  await doisAmigos(env);
  const ok = await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "damas", convidar: "beto10" });
  assert.equal(ok.status, 200);
  assert.equal((await chamar(env, "beto", "POST", `/brazzuca/online/mesa/${ok.d.codigo}/recusar`, {})).status, 200);
  assert.deepEqual((await chamar(env, "beto", "GET", "/brazzuca/online/convites")).d.convites, []);
});

test("ataques: outra conta não lê, não joga, não entra em mesa cheia, código ruim, sair apaga", async () => {
  const env = ambiente();
  await doisAmigos(env);
  await chamar(env, "carla", "PUT", "/brazzuca/online/perfil", { apelido: "Carla" });
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "damas" })).d;
  const base = `/brazzuca/online/mesa/${c.codigo}`;
  assert.equal((await chamar(env, "carla", "GET", base)).status, 403, "ler mesa alheia");
  assert.equal((await chamar(env, "carla", "POST", base + "/jogar", { n: 0, m: { f: 1, p: [2] } })).status, 403);
  assert.equal((await chamar(env, "carla", "POST", base + "/desistir", {})).status, 403);
  assert.equal((await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo })).status, 200);
  assert.equal((await chamar(env, "carla", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo })).status, 409, "mesa cheia");
  assert.equal((await chamar(env, "carla", "POST", base + "/convidar", { apelido: "Ana_Jogos" })).status, 403);
  assert.equal((await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: "x" })).status, 400);
  assert.equal((await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: "ZZZZZ" })).status, 404);
  assert.equal((await chamar(env, "beto", "GET", "/brazzuca/online/mesa/ab'c")).status, 404);
  assert.equal((await chamar(env, "ana", "POST", base + "/sumiu", {})).status, 400, "o outro acabou de aparecer");
  assert.ok(!JSON.stringify((await chamar(env, "ana", "GET", base)).d).includes('"u"'));
  assert.equal((await chamar(env, "ana", "POST", base + "/sair", {})).status, 200);
  assert.equal((await chamar(env, "beto", "POST", base + "/sair", {})).d.saiu, true);
  assert.equal((await chamar(env, "ana", "GET", base)).status, 404, "mesa apagada");
});

test("limpeza: mesas velhas e convites vencidos somem", async () => {
  const env = ambiente();
  await doisAmigos(env);
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "velha", convidar: "Beto10" })).d;
  await limparBrazzucaOnline(env, relogio + 3600 * 1000 + 1);
  assert.equal((await env.DB.prepare("SELECT count(*) n FROM bz_convites").first()).n, 0);
  assert.equal((await env.DB.prepare("SELECT count(*) n FROM bz_mesas WHERE codigo = ?").bind(c.codigo).first()).n, 1);
  await limparBrazzucaOnline(env, relogio + 6 * 3600 * 1000 + 1);
  assert.equal((await env.DB.prepare("SELECT count(*) n FROM bz_mesas").first()).n, 0);
});
