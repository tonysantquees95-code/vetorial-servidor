import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { novaMesa, entrar, jogar, finalizar, sumiu, desistir, sair, revanche, mensagem, visao, limparLance, JOGOS, SUMIU_MS, CHAT_INTERVALO_MS } from "../src/brazzuca/mesa.js";
import { limparMensagem } from "../src/brazzuca/chat.js";
import { tratarBrazzucaOnline } from "../src/brazzuca/online.js";

function mesaN(jogo, n, lugares = n) {
  const { estado: e, erro } = novaMesa(jogo, "u1", "Ana", 5, lugares);
  assert.ok(!erro, erro);
  for (let i = 2; i <= n; i++) assert.ok(entrar(e, "u" + i, "Jog" + i).ok);
  return e;
}
const abrir = (e, q = 1, nv = 0) => { const r = jogar(e, 0, 0, { r: q, nv }); assert.ok(r.ok, r.erro); return r; };

test("mesa de 2 a 4: só os lugares que o jogo aceita, e só começa quando enche", () => {
  assert.ok(novaMesa("velha", "u1", "Ana", 1, 3).erro, "velha é só de 2");
  assert.ok(novaMesa("truco", "u1", "Ana", 1, 4).erro, "truco ainda não tem mesa de 4");
  assert.ok(novaMesa("domino", "u1", "Ana", 1, 3).erro, "dominó é de 2 ou 4");
  const d = novaMesa("domino", "u1", "Ana", 1, 4).estado;
  assert.equal(d.eq, true); assert.equal(d.placar.length, 3); assert.equal(d.max, 4);
  assert.equal(novaMesa("domino", "u1", "Ana", 1, 2).estado.eq, false);
  const v = novaMesa("viracor", "u1", "Ana", 1, 3).estado;
  assert.equal(v.placar.length, 4);
  assert.ok(entrar(v, "u2", "Ana").ok);
  assert.equal(v.jogadores[1].nome, "Ana 2", "nome repetido ganha número");
  assert.equal(v.comecou, false);
  assert.ok(entrar(v, "u3", "Ana").ok);
  assert.equal(v.jogadores[2].nome, "Ana 3");
  assert.equal(v.comecou, true);
  assert.ok(entrar(v, "u4", "Zé").erro, "mesa cheia");
  for (const j of Object.keys(JOGOS)) assert.ok(JOGOS[j].lugares.includes(2) || JOGOS[j].lugares.length, j);
});

test("antes de começar: convidado sai e libera o lugar; anfitrião sair cancela a mesa", () => {
  const v = novaMesa("viracor", "u1", "Ana", 1, 4).estado;
  entrar(v, "u2", "Beto"); entrar(v, "u3", "Carla");
  assert.deepEqual(sair(v, 1), { ok: true });
  assert.deepEqual(v.jogadores.map((j) => j.nome), ["Ana", "Carla"]);
  assert.ok(sair(v, 0).vazia);
});

test("jogos de vez: só números, rodada aberta por r, vez passada por nv, z fecha a rodada", () => {
  const e = mesaN("viracor", 3);
  assert.ok(jogar(e, 0, 0, { p: 1, nv: 1 }).erro, "ninguém joga antes de abrir a rodada");
  assert.ok(jogar(e, 0, 0, { r: 1 }).erro, "r precisa de quem começa");
  assert.ok(jogar(e, 0, 0, { r: 1, nv: 3 }).erro, "começa quem existe");
  assert.ok(jogar(e, 2, 0, { r: 1, nv: 1 }).ok);
  assert.ok(jogar(e, 1, 0, { r: 1, nv: 1 }).nada, "o segundo aparelho manda o mesmo r e não duplica");
  assert.equal(e.rq, 1); assert.equal(e.vez, 1); assert.equal(e.lances.length, 1);
  assert.ok(jogar(e, 0, 1, { p: 2, nv: 2 }).erro, "fora da vez");
  assert.ok(jogar(e, 1, 0, { p: 2, nv: 2 }).atrasada, "n errado");
  for (const ruim of [null, [], "x", 5, {}, { p: "1", nv: 2 }, { P: 1, nv: 2 }, { p: 1.5, nv: 2 }, { p: 1, nv: 9 }, { p: { a: 1 }, nv: 2 }, { p: 5000, nv: 2 }, { aaaa: 1, nv: 2 }, { p: [1, "2"], nv: 2 }, { o: 1, nv: 2 }])
    assert.ok(jogar(e, 1, 1, ruim).erro, JSON.stringify(ruim));
  assert.ok(jogar(e, 1, 1, { p: 2, c: [1, 2], nv: 2, bomba: "<b>" }).erro, "texto no lance");
  assert.ok(jogar(e, 1, 1, { p: 2, c: [1, 2], nv: 2 }).ok);
  assert.deepEqual(e.lances[1], { s: 1, m: { p: 2, c: [1, 2], nv: 2 } });
  assert.equal(e.vez, 2);
  assert.ok(jogar(e, 2, 2, { p: 3, z: 1 }).ok, "fim da rodada não precisa de nv");
  assert.equal(e.vez, -1);
  assert.ok(jogar(e, 0, 3, { p: 1, nv: 1 }).erro, "ninguém joga até o próximo r");
  assert.ok(jogar(e, 0, 3, { r: 3, nv: 0 }).nada, "rodada fora de ordem é ignorada");
  assert.ok(jogar(e, 0, 3, { r: 2, nv: 0 }).ok);
  assert.equal(e.vez, 0);
});

test("limparLance: nada de texto, só números e listas curtas", () => {
  assert.deepEqual(limparLance({ a: 1, bc: [1, 2, 3] }), { a: 1, bc: [1, 2, 3] });
  assert.equal(limparLance({ a: "1" }), null);
  assert.equal(limparLance({ a: Array(13).fill(1) }), null);
  assert.equal(limparLance(Object.fromEntries("abcdefghi".split("").map((k) => [k, 1]))), null);
});

test("mesa de 3 sem dupla: quem desiste sai, a vez pula e o último que resta vence", () => {
  const e = mesaN("viracor", 3);
  abrir(e, 1, 1);
  assert.ok(desistir(e, 1).ok);
  assert.equal(e.fora[1], true);
  assert.equal(e.fim, null, "os outros dois seguem");
  assert.equal(e.vez, 2, "a vez de quem saiu passa para o próximo");
  assert.deepEqual(e.lances.at(-1), { s: 1, m: { o: 1 } });
  assert.ok(jogar(e, 2, e.lances.length, { p: 1, nv: 1 }).erro, "ninguém passa a vez para quem saiu");
  assert.ok(jogar(e, 2, e.lances.length, { p: 1, nv: 0 }).ok);
  assert.ok(desistir(e, 0).ok);
  assert.deepEqual(e.fim, { v: 2, motivo: "desistencia" });
  assert.deepEqual(e.placar, [0, 0, 1, 0]);
  assert.ok(desistir(e, 2).nada);
});

test("mesa de 4 em duplas (dominó): resultado é a equipe; desistir dá a vitória à outra dupla", () => {
  const e = mesaN("domino", 4);
  abrir(e, 1, 3);
  assert.ok(jogar(e, 3, 1, { t: [6, 6], l: 1, nv: 0 }).ok);
  assert.ok(finalizar(e, 0, 2, 5).erro, "equipe só 0 ou 1");
  assert.ok(finalizar(e, 0, 0, 5).ok); assert.equal(e.fim, null);
  assert.ok(finalizar(e, 1, 1, 6).ok); assert.equal(e.fim, null, "dois dizem coisas diferentes: espera");
  assert.ok(finalizar(e, 2, 0, 7).ok);
  assert.deepEqual(e.fim, { v: 0, motivo: "confirmado" }, "duas pessoas concordam");
  assert.deepEqual(e.placar, [1, 0, 0]);
  const f = mesaN("domino", 4);
  abrir(f);
  assert.ok(desistir(f, 2).ok);
  assert.deepEqual(f.fim, { v: 1, motivo: "desistencia" }, "lugar 2 é da equipe 0");
  const g = mesaN("domino", 4);
  abrir(g);
  for (const [q, v] of [[0, 0], [1, 1], [2, -1], [3, 1]]) finalizar(g, q, v, 1);
  assert.deepEqual(g.fim, { v: 1, motivo: "confirmado" });
});

test("duelo: desacordo entre os dois vira empate, como antes", () => {
  const e = mesaN("domino", 2);
  abrir(e, 1, 0);
  finalizar(e, 0, 0, 1); finalizar(e, 1, 1, 2);
  assert.deepEqual(e.fim, { v: -1, motivo: "divergencia" });
});

test("sumir em mesa de 3: precisa dizer quem, e só vale depois de 90 s", () => {
  const e = mesaN("viracor", 3);
  abrir(e, 1, 0);
  const vistos = [1000, 1000, 1000];
  assert.ok(sumiu(e, 0, vistos, 2000).erro, "falta o alvo");
  assert.ok(sumiu(e, 0, vistos, 2000, 0).erro, "ninguém some de si mesmo");
  assert.ok(sumiu(e, 0, vistos, 2000, 1).erro, "ainda não deu 90 s");
  assert.ok(sumiu(e, 0, vistos, 1000 + SUMIU_MS, 1).ok);
  assert.equal(e.fora[1], true); assert.equal(e.fim, null);
});

test("corrida: progresso só sobe, x tira da rodada, quem avisa primeiro vence, todos fora = empate", () => {
  const e = mesaN("paciencia", 3);
  assert.ok(jogar(e, 0, 0, { g: 101 }).erro && jogar(e, 0, 0, { g: -1 }).erro && jogar(e, 0, 0, { g: "5" }).erro && jogar(e, 0, 0, {}).erro);
  assert.ok(jogar(e, 0, 0, { g: 40 }).ok);
  assert.ok(jogar(e, 0, 0, { g: 30 }).nada, "progresso não volta");
  assert.equal(e.prog[0], 40);
  assert.equal(e.lances.length, 0, "corrida não guarda lance");
  assert.ok(jogar(e, 1, 0, { x: 1 }).ok);
  assert.ok(jogar(e, 1, 0, { g: 50 }).erro, "quem saiu não joga");
  assert.ok(finalizar(e, 1, 1, 1).erro);
  assert.ok(finalizar(e, 2, 2, 1).ok);
  assert.deepEqual(e.fim, { v: 2, motivo: "chegou" });
  assert.deepEqual(e.placar, [0, 0, 1, 0]);
  assert.ok(finalizar(e, 0, 0, 2).nada, "já acabou");
  const t = mesaN("forca", 2);
  jogar(t, 0, 0, { x: 1 }); jogar(t, 1, 0, { x: 1 });
  assert.deepEqual(t.fim, { v: -1, motivo: "todos" });
  assert.ok(revanche(t, 0, 9).ok && revanche(t, 1, 9).ok);
  assert.deepEqual(t.fora, [false, false]); assert.deepEqual(t.prog, [0, 0]); assert.equal(t.semente, 9); assert.equal(t.rodada, 2);
});

test("grade compartilhada (sudoku, encaixa, caça): qualquer um joga a qualquer hora, na ordem em que chega", () => {
  const e = mesaN("sudoku", 3);
  assert.equal(e.vez, -1);
  assert.ok(jogar(e, 2, 0, { c: 40, v: 5 }).ok);
  assert.ok(jogar(e, 0, 0, { c: 40, v: 7 }).ok, "o n não importa: os aparelhos decidem quem chegou primeiro");
  assert.deepEqual(e.lances.map((l) => l.s), [2, 0]);
  for (const ruim of [null, "x", { c: "4" }, { c: 1, o: 1 }, { r: 1, nv: 0 }, { c: 1, t: { a: 1 } }]) assert.ok(jogar(e, 1, 0, ruim).erro, JSON.stringify(ruim));
  e.lances.length = 1499;
  assert.ok(jogar(e, 1, 0, { c: 1, v: 1 }).ok);
  assert.ok(jogar(e, 1, 0, { c: 2, v: 1 }).erro, "limite de lances");
  assert.ok(finalizar(e, 0, 0, 1).ok && finalizar(e, 2, 0, 2).ok);
  assert.deepEqual(e.fim, { v: 0, motivo: "confirmado" });
  const f = mesaN("caca", 2);
  assert.ok(jogar(f, 1, 0, { k: 3 }).ok);
  assert.ok(desistir(f, 0).ok);
  assert.deepEqual(f.fim, { v: 1, motivo: "desistencia" });
});

test("revanche em mesa de 3: só quando todos pedem e ninguém saiu; recomeça pedindo novo r", () => {
  const e = mesaN("viracor", 3);
  abrir(e);
  desistir(e, 0); desistir(e, 1);
  assert.equal(e.fim.v, 2);
  assert.ok(revanche(e, 0, 1).ok && revanche(e, 1, 1).ok);
  assert.equal(e.fim === null, false);
  assert.ok(revanche(e, 2, 77).ok);
  assert.equal(e.fim, null); assert.equal(e.rq, 0); assert.equal(e.vez, -1); assert.equal(e.primeiro, 1); assert.deepEqual(e.fora, [false, false, false]);
  assert.ok(jogar(e, 0, 0, { r: 1, nv: 1 }).ok);
  const f = mesaN("viracor", 3);
  abrir(f); desistir(f, 0); desistir(f, 1);
  sair(f, 2);
  assert.ok(revanche(f, 1, 3).erro, "alguém saiu da mesa");
});

test("chat: uma mensagem por vez, guarda 30, visão esconde quem a pessoa bloqueou", () => {
  const e = mesaN("viracor", 3);
  assert.ok(mensagem(e, 0, "oi pessoal", 10_000).ok);
  assert.ok(mensagem(e, 0, "oi de novo", 10_000 + CHAT_INTERVALO_MS - 1).erro);
  assert.ok(mensagem(e, 1, "e aí", 10_001).ok, "o limite é por pessoa");
  assert.ok(mensagem(e, 0, "", 99_000).erro);
  for (let i = 0; i < 40; i++) mensagem(e, 2, "m" + i, 100_000 + i * 2000);
  assert.equal(e.chat.length, 30);
  assert.equal(e.chat.at(-1).n, e.cn);
  assert.ok(visao(e, 0, "AAAAA", [2]).chat.every((c) => c.s !== 2));
  assert.ok(visao(e, 0, "AAAAA").chat.length === 30);
  assert.ok(!JSON.stringify(visao(e, 0, "AAAAA")).includes("u1"));
});

test("filtro do chat: palavrão, contato e link saem; conversa normal passa", () => {
  const ok = (t) => assert.deepEqual(limparMensagem(t), { texto: t, mudou: false }, t);
  ok("Boa jogada!"); ok("Calma que eu penso..."); ok("Mongólia fica na Ásia"); ok("Vamos de novo? Bora!"); ok("o bichano dormiu"); ok("Cuidado aí");
  const t = (bruto) => limparMensagem(bruto).texto;
  assert.equal(t("você é um idiota"), "você é um ******");
  assert.match(t("p0rr4 de jogo"), /^\*{5} de jogo$/);
  assert.match(t("vai p u t a ver"), /^vai \* \* \* \* ver$/);
  assert.ok(limparMensagem("p u t a").erro, "mensagem só de palavrão não vai");
  assert.match(t("vai se foder"), /^vai se \*{5}$/);
  assert.ok(!/putaria/i.test(t("que PUTARIA é essa")));
  for (const c of ["me chama no zap: 51999998888", "51 99999-8888", "meu email é joao@gmail.com", "entra em www.site.com/x", "https://x.com/abc", "me segue @fulano123", "site: oi.com.br"])
    assert.ok(/•••/.test(t("oi " + c)), c);
  assert.ok(!/\d{8}/.test(t("51 99999-8888")));
  assert.deepEqual(limparMensagem("   "), { erro: "Escreva alguma coisa." });
  assert.ok(limparMensagem("www.a.com").erro, "mensagem só de link não vai");
  assert.ok(limparMensagem("x".repeat(500)).texto.length <= 120);
  assert.ok(!/[<>]/.test(t("<script>alert(1)</script>")));
  assert.ok(!/[\u2028\u202e\u200b]/.test(t("a\u202eb\u200bc\u2028d")));
});

// ---------------------------------------------------------------- rotas
const autenticar = async (env, req) => {
  const t = /^Bearer\s+(\S+)/.exec(req.headers.get("authorization") || "");
  if (!t) { const e = new Error("Entre de novo."); e.status = 401; throw e; }
  return { usuario: { id: t[1] }, app: "brazzuca" };
};
let relogio = 5_000_000;
async function chamar(env, quem, metodo, caminho, corpo) {
  const url = new URL("https://x" + caminho);
  const req = new Request(url, { method: metodo, headers: { authorization: "Bearer " + quem, ...(corpo ? { "content-type": "application/json" } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const r = await tratarBrazzucaOnline(req, env, url, url.pathname, { autenticar, agora: relogio });
  return { status: r.status, d: await r.json() };
}
async function gente(env, nomes) {
  for (const n of nomes) assert.equal((await chamar(env, n, "PUT", "/brazzuca/online/perfil", { apelido: n[0].toUpperCase() + n.slice(1) })).status, 200);
}
async function amigos(env, a, b) {
  await chamar(env, a, "POST", "/brazzuca/online/amigos/pedir", { apelido: b });
  assert.equal((await chamar(env, b, "POST", "/brazzuca/online/amigos/aceitar", { apelido: a })).d.amigos, true);
}

test("rotas: mesa de 3 pelo servidor, com lugares, entrada, chat e fim de rodada", async () => {
  const env = { DB: bancoDeTeste() };
  await gente(env, ["ana", "beto", "carla"]);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "viracor", lugares: 5 })).status, 400);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "velha", lugares: 3 })).status, 400);
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "viracor", lugares: 3 })).d;
  assert.equal(c.max, 3); assert.equal(c.comecou, false);
  const b = (await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo })).d;
  assert.equal(b.eu, 1); assert.equal(b.comecou, false, "falta a Carla");
  const k = (await chamar(env, "carla", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo })).d;
  assert.equal(k.eu, 2); assert.equal(k.comecou, true);
  const base = `/brazzuca/online/mesa/${c.codigo}`;
  assert.equal((await chamar(env, "ana", "POST", base + "/jogar", { n: 0, m: { r: 1, nv: 0 } })).d.vez, 0);
  const x = await chamar(env, "beto", "POST", base + "/jogar", { n: 0, m: { r: 1, nv: 0 } });
  assert.equal(x.status, 200); assert.equal(x.d.lances.length, 1, "r repetido não duplica");
  assert.equal((await chamar(env, "ana", "POST", base + "/jogar", { n: 1, m: { p: 3, nv: 1 } })).d.vez, 1);
  assert.equal((await chamar(env, "carla", "POST", base + "/jogar", { n: 2, m: { p: 3, nv: 1 } })).status, 400);
  const g = (await chamar(env, "carla", "GET", base)).d;
  assert.equal(g.mudou, true); assert.deepEqual(g.semSinal, []);
  relogio += 60_000; // ninguém consultou: todos sem sinal, menos quem pergunta
  const h = (await chamar(env, "carla", "GET", base)).d;
  assert.deepEqual(h.semSinal.sort(), [0, 1]); assert.equal(h.outroOnline, false);
  assert.equal((await chamar(env, "carla", "POST", base + "/sumiu", { alvo: 0 })).status, 400, "só depois de 90 s");
  relogio += 40_000;
  const s = await chamar(env, "carla", "POST", base + "/sumiu", { alvo: 0 });
  assert.equal(s.status, 200); assert.deepEqual(s.d.fora, [true, false, false]);
  assert.equal((await chamar(env, "carla", "POST", base + "/sumiu", { alvo: 7 })).status, 400);
  const sair1 = await chamar(env, "beto", "POST", base + "/sair", {});
  assert.equal(sair1.status, 200);
  assert.equal((await chamar(env, "carla", "GET", base)).d.fim.v, 2, "sobrou a Carla");
});

test("rotas: convidado que sai da sala de espera libera o lugar; mesa cancelada some", async () => {
  const env = { DB: bancoDeTeste() };
  await gente(env, ["ana", "beto", "carla"]);
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "memoria", lugares: 3 })).d;
  await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo });
  const base = `/brazzuca/online/mesa/${c.codigo}`;
  assert.equal((await chamar(env, "beto", "POST", base + "/sair", {})).status, 200);
  assert.equal((await chamar(env, "beto", "GET", base)).status, 403, "beto não está mais na mesa");
  assert.equal((await chamar(env, "carla", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo })).d.eu, 1);
  await chamar(env, "ana", "POST", base + "/sair", {});
  assert.equal((await chamar(env, "carla", "GET", base)).status, 404);
});

async function mesaDeTres(env) {
  await gente(env, ["ana", "beto", "carla"]);
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "viracor", lugares: 3 })).d;
  await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo });
  await chamar(env, "carla", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo });
  return `/brazzuca/online/mesa/${c.codigo}`;
}

test("chat pelas rotas: filtra, limita, esconde quem foi bloqueado e nunca mostra o usuário", async () => {
  const env = { DB: bancoDeTeste() };
  const base = await mesaDeTres(env);
  const m = await chamar(env, "ana", "POST", base + "/chat", { t: "oi, me chama no zap: 51999998888 idiota" });
  assert.equal(m.status, 200);
  assert.equal(m.d.chat[0].t, "oi, me chama no •••");
  assert.equal(m.d.chat[0].s, 0);
  assert.ok(!JSON.stringify(m.d).includes('"u"'));
  assert.equal((await chamar(env, "ana", "POST", base + "/chat", { t: "de novo" })).status, 400, "rápido demais");
  relogio += 2000;
  assert.equal((await chamar(env, "ana", "POST", base + "/chat", { t: "   " })).status, 400);
  assert.equal((await chamar(env, "ana", "POST", base + "/chat", { t: "www.x.com" })).status, 400);
  assert.equal((await chamar(env, "outra", "POST", base + "/chat", { t: "oi" })).status, 409, "sem apelido não entra");
  await gente(env, ["dora"]);
  assert.equal((await chamar(env, "dora", "POST", base + "/chat", { t: "oi" })).status, 403, "quem não está na mesa não fala");
  assert.equal((await chamar(env, "beto", "GET", base)).d.chat.length, 1);
  assert.equal((await chamar(env, "beto", "POST", "/brazzuca/online/bloquear", { apelido: "ana" })).status, 200);
  assert.deepEqual((await chamar(env, "beto", "GET", base)).d.chat, [], "beto não vê a Ana");
  assert.equal((await chamar(env, "carla", "GET", base)).d.chat.length, 1, "a Carla vê");
  assert.deepEqual((await chamar(env, "beto", "GET", "/brazzuca/online/bloqueados")).d.bloqueados, [{ apelido: "Ana" }]);
  assert.equal((await chamar(env, "beto", "POST", "/brazzuca/online/desbloquear", { apelido: "ana" })).status, 200);
  assert.equal((await chamar(env, "beto", "GET", base)).d.chat.length, 1);
});

test("bloqueio: some a amizade, barra pedido, convite e entrada na mesma mesa, sem revelar", async () => {
  const env = { DB: bancoDeTeste() };
  await gente(env, ["ana", "beto", "carla"]);
  await amigos(env, "ana", "beto");
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/bloquear", { apelido: "ninguem" })).status, 404);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/bloquear", { apelido: "ana" })).status, 400);
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "damas", convidar: "beto" })).d;
  assert.equal((await chamar(env, "beto", "GET", "/brazzuca/online/convites")).d.convites.length, 1);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/bloquear", { apelido: "beto" })).status, 200);
  assert.deepEqual((await chamar(env, "ana", "GET", "/brazzuca/online/amigos")).d.amigos, []);
  assert.deepEqual((await chamar(env, "beto", "GET", "/brazzuca/online/convites")).d.convites, [], "convite antigo some");
  const pedido = await chamar(env, "beto", "POST", "/brazzuca/online/amigos/pedir", { apelido: "ana" });
  assert.equal(pedido.status, 404, "quem foi bloqueado recebe o mesmo erro de apelido inexistente");
  const entrada = await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo });
  assert.equal(entrada.status, 409); assert.match(entrada.d.error, /Não foi possível/);
  assert.equal((await chamar(env, "carla", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo })).status, 200);
  assert.equal((await chamar(env, "ana", "POST", "/brazzuca/online/bloquear", { apelido: "beto" })).status, 200, "repetir não dá erro");
});

test("denúncia: guarda o trecho, avisa o Painel Dev e silencia quem leva 3 denúncias de pessoas diferentes", async () => {
  const env = { DB: bancoDeTeste() };
  await gente(env, ["ana", "beto", "carla", "dora"]);
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "viracor", lugares: 4 })).d;
  const base = `/brazzuca/online/mesa/${c.codigo}`;
  for (const q of ["beto", "carla", "dora"]) await chamar(env, q, "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo });
  const falou = (await chamar(env, "ana", "POST", base + "/chat", { t: "você é feio" })).d;
  const n = falou.chat[0].n;
  assert.equal((await chamar(env, "ana", "POST", base + "/denunciar", { n })).status, 400, "denunciar a si mesmo");
  assert.equal((await chamar(env, "beto", "POST", base + "/denunciar", { n: 99 })).status, 404);
  assert.equal((await chamar(env, "beto", "POST", base + "/denunciar", { n, motivo: "<b>ofensa</b>" })).status, 200);
  assert.equal((await chamar(env, "beto", "POST", base + "/denunciar", { n })).status, 200, "repetir não duplica");
  let linhas = (await env.DB.prepare("SELECT * FROM bz_denuncias").all()).results;
  assert.equal(linhas.length, 1);
  assert.equal(linhas[0].texto, "você é feio"); assert.equal(linhas[0].contra_nome, "Ana"); assert.ok(!/[<>]/.test(linhas[0].motivo));
  const alertas = (await env.DB.prepare("SELECT tipo, app, titulo FROM dev_alertas").all()).results;
  assert.deepEqual(alertas.map((a) => [a.tipo, a.app]), [["denuncia", "brazzuca"]]);
  relogio += 2000;
  assert.equal((await chamar(env, "ana", "POST", base + "/chat", { t: "ainda posso falar" })).status, 200);
  const n2 = (await chamar(env, "ana", "GET", base)).d.chat.at(-1).n;
  await chamar(env, "carla", "POST", base + "/denunciar", { n: n2 });
  relogio += 2000;
  assert.equal((await chamar(env, "ana", "POST", base + "/chat", { t: "mais uma" })).status, 200, "duas denúncias ainda não silenciam");
  await chamar(env, "dora", "POST", base + "/denunciar", { n: n2 });
  relogio += 2000;
  const mudo = await chamar(env, "ana", "POST", base + "/chat", { t: "e agora?" });
  assert.equal(mudo.status, 403);
  assert.match(mudo.d.error, /desligado/);
  assert.equal((await chamar(env, "ana", "POST", base + "/frase", { i: 1 })).status, 200, "frases prontas continuam");
  const sil = (await env.DB.prepare("SELECT silenciado FROM bz_perfis WHERE apelido = 'Ana'").first()).silenciado;
  assert.ok(sil > relogio + 23 * 3600 * 1000 && sil <= relogio + 24 * 3600 * 1000, "o silêncio dura 24 h");
});

test("denúncia: limite por dia", async () => {
  const env = { DB: bancoDeTeste() };
  await gente(env, ["ana", "beto"]);
  const c = (await chamar(env, "ana", "POST", "/brazzuca/online/mesa/criar", { jogo: "damas" })).d;
  await chamar(env, "beto", "POST", "/brazzuca/online/mesa/entrar", { codigo: c.codigo });
  const base = `/brazzuca/online/mesa/${c.codigo}`;
  let ultimo;
  for (let i = 0; i < 11; i++) {
    relogio += 2000;
    const f = await chamar(env, "ana", "POST", base + "/chat", { t: "mensagem " + i });
    ultimo = await chamar(env, "beto", "POST", base + "/denunciar", { n: f.d.chat.at(-1).n });
  }
  assert.equal(ultimo.status, 429);
});
