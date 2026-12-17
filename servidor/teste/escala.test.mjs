import { limparPublicado, tratarEscala } from "../src/escala/rotas.js";
// Escala Inteligente: coordenador (Vetorial ID) e colaborador (acesso criado pelo coordenador).
import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import worker from "../src/index.js";

process.removeAllListeners("warning");
const ctx = { waitUntil: (p) => p?.catch?.(() => {}) };
const novo = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123" });
async function chamar(env, metodo, caminho, { t, corpo, ip = "1.1.1.1" } = {}) {
  const r = await worker.fetch(new Request("https://v.test" + caminho, { method: metodo, headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }), env, ctx);
  return { s: r.status, j: await r.json().catch(() => null) };
}
async function coordenador(env, email, n) {
  const r = await chamar(env, "POST", "/id/cadastrar", { corpo: { email, senha: "senha-forte-123", nome: email, dispositivo: { id: `aparelho-${n}-xxxxxxxx`, nome: "A", plataforma: "web" } }, ip: `9.9.${n}.1` });
  const t = r.j.token;
  const c = await chamar(env, "GET", "/escala-api/coordenador", { t });
  return { t, codigo: c.j.codigo };
}
const ESCALA = { feita: "Chefe", liberada: "Chefe", pessoas: [{ id: "e0", nome: "Ana", g: "M" }, { id: "e1", nome: "Bia", g: "T" }], dias: { "2026-12-03": { e0: "07:00-16:24", e1: "FE", x9: "X", segredo: "<script>" } } };
const acesso = async (env, c, emp, nome) => (await chamar(env, "POST", "/escala-api/acessos", { t: c.t, corpo: { emp, nome } })).j;
const entrar = (env, codigo, a, senha = a.senha, ip) => chamar(env, "POST", "/escala-api/entrar", { corpo: { codigo, login: a.login, senha }, ip });

test("coordenador libera; colaborador troca a senha e vê só o que pode", async () => {
  const env = novo();
  const c = await coordenador(env, "chefe@x.com", 1);
  assert.equal((await chamar(env, "PUT", "/escala-api/coordenador", { t: c.t, corpo: { versao: 0, dados: { n: 1 } } })).j.versao, 1);
  assert.equal((await chamar(env, "PUT", "/escala-api/coordenador", { t: c.t, corpo: { versao: 0, dados: { n: 2 } } })).s, 409);
  await chamar(env, "POST", "/escala-api/publicar", { t: c.t, corpo: { publicado: ESCALA } });
  const a = await acesso(env, c, "e0", "Ana Souza");
  assert.equal(a.login, "ana.souza");
  const e = await entrar(env, c.codigo, a);
  assert.equal(e.j.trocar, true);
  assert.deepEqual((await chamar(env, "GET", "/escala-api/minha", { t: e.j.token })).j, { trocar: true }, "sem trocar a senha não vê nada");
  assert.equal((await chamar(env, "POST", "/escala-api/senha", { t: e.j.token, corpo: { nova: a.senha } })).s, 400);
  assert.equal((await chamar(env, "POST", "/escala-api/senha", { t: e.j.token, corpo: { nova: "minha-senha" } })).s, 200);
  const v = (await chamar(env, "GET", "/escala-api/minha", { t: e.j.token })).j;
  assert.equal(v.voce, "e0");
  assert.deepEqual(v.escala.dias["2026-12-03"], { e0: "07:00-16:24" }, "o motivo da folga do colega não aparece e lixo é descartado");
  await chamar(env, "POST", "/escala-api/sair", { t: e.j.token });
  assert.equal((await chamar(env, "GET", "/escala-api/minha", { t: e.j.token })).s, 401);
});

test("ataques: sem login, outra conta, colaborador tentando ser coordenador, força bruta e desligado", async () => {
  const env = novo();
  const c = await coordenador(env, "chefe@x.com", 1);
  const outro = await coordenador(env, "outro@x.com", 2);
  await chamar(env, "POST", "/escala-api/publicar", { t: c.t, corpo: { publicado: ESCALA } });
  const a = await acesso(env, c, "e0", "Ana");
  for (const [m, p] of [["GET", "/escala-api/coordenador"], ["PUT", "/escala-api/coordenador"], ["POST", "/escala-api/publicar"], ["POST", "/escala-api/acessos"], ["DELETE", "/escala-api/acessos"], ["GET", "/escala-api/minha"]]) {
    assert.equal((await chamar(env, m, p)).s, 401, `${m} ${p}`);
  }
  const e = await entrar(env, c.codigo, a);
  assert.equal((await chamar(env, "GET", "/escala-api/coordenador", { t: e.j.token })).s, 401);
  assert.equal((await chamar(env, "GET", "/escala-api/minha", { t: c.t })).s, 401);
  // outra conta não apaga nem enxerga o que não é dela
  await chamar(env, "DELETE", "/escala-api/acessos/e0", { t: outro.t });
  await chamar(env, "DELETE", "/escala-api/acessos", { t: outro.t });
  assert.equal((await entrar(env, c.codigo, a)).s, 200);
  assert.deepEqual((await chamar(env, "GET", "/escala-api/coordenador", { t: outro.t })).j.acessos, []);
  assert.equal((await entrar(env, outro.codigo, a)).s, 401, "o usuário só vale na própria equipe");
  // desligado perde o acesso na hora, inclusive a sessão aberta
  const t = (await entrar(env, c.codigo, a)).j.token;
  await chamar(env, "DELETE", "/escala-api/acessos/e0", { t: c.t });
  assert.equal((await chamar(env, "GET", "/escala-api/minha", { t })).s, 401);
  const b = await acesso(env, c, "e1", "Bia");
  for (let i = 0; i < 8; i++) assert.equal((await entrar(env, c.codigo, b, "errada", "5.5.5.5")).s, 401);
  assert.equal((await entrar(env, c.codigo, b, b.senha, "5.5.5.5")).s, 429);
});

test("publicado: o dia de corte do mês é guardado e valor estranho vira 1", () => {
  const base = { pessoas: [], dias: {} };
  assert.equal(limparPublicado({ ...base, corte: 16 }).corte, 16);
  const festas = limparPublicado({ pessoas: [{ id: "a", nome: "A", g: "M" }, { id: "b", nome: "B", g: "M" }], dias: { "2026-12-24": { a: "FN", b: "FAN" } } });
  assert.deepEqual(festas.dias["2026-12-24"], { a: "FN", b: "FAN" });
  for (const corte of [undefined, 0, 29, 3.5, "16", "<img>"]) assert.equal(limparPublicado({ ...base, corte }).corte, 1);
});

test("leitura por foto: só coordenador, 5 por dia, falha não gasta e a tabela é filtrada", async () => {
  const env = novo();
  const c = await coordenador(env, "chefe@x.com", 1);
  const arquivo = { mime: "image/jpeg", dados: "/9j/4AAQSkZJRg==" };
  const pedir = async (ler, t = c.t, a = arquivo) => {
    const r = await tratarEscala(new Request("https://v.test/escala-api/ler-foto", { method: "POST", headers: { authorization: `Bearer ${t}` }, body: JSON.stringify({ arquivo: a }) }), env, null, "/escala-api/ler-foto", Date.now(), { ler });
    return { s: r.status, j: await r.json() };
  };
  const dias = (v) => Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`${16 + i}/11`, v[i] ?? ""]));
  const boa = async () => ({ texto: "```json\n" + JSON.stringify({ inicio: "2026-11-16", fim: "2026-11-22", pessoas: [
    { nome: "Ana; <b>", entrada: "7:00", saida: "15:20", dias: dias(["x", "-", "10h", "banana", "FE"]) },
    { nome: "Bia", entrada: "23:00", saida: "07:20", dias: { "22/11": "X", "16/11": "FE", "17/11": "", "18/11": "", "19/11": "", "21/11": "" } }] }) + "\n```" });
  assert.equal((await pedir(boa, "ec_abc")).s, 401);
  assert.equal((await pedir(boa, c.t, { mime: "image/jpeg", dados: "aGVsbG8=" })).s, 400);
  assert.equal((await pedir(async () => { throw new Error("caiu"); })).s, 502);
  assert.equal((await pedir(async () => ({ texto: "não sei" }))).s, 422);
  const r = await pedir(boa);
  assert.equal(r.s, 200);
  assert.equal(r.j.restantes, 4, "as duas falhas não foram gastas");
  assert.deepEqual(r.j.pessoas[0].c, ["X", "-", "10", "?", "FE", "", ""]);
  assert.equal(r.j.pessoas[0].nome, "Ana <b>");
  assert.equal(r.j.pessoas[0].g, "M");
  assert.equal(r.j.pessoas[1].g, "N");
  assert.deepEqual(r.j.pessoas[1].c, ["FE", "", "", "", "?", "", "X"], "dia esquecido vira dúvida e não empurra os outros");
  const vazia = async () => ({ texto: JSON.stringify({ inicio: "2026-11-16", fim: "2026-11-22", pessoas: [{ nome: "Ana", dias: {} }] }) });
  assert.equal((await pedir(vazia)).s, 422, "grade toda em dúvida não é entregue nem gasta");
  for (let i = 0; i < 4; i++) assert.equal((await pedir(boa)).s, 200);
  assert.equal((await pedir(boa)).s, 429);
});

test("ciente: colaborador confirma a escala e uma nova liberação zera a confirmação", async () => {
  const env = novo();
  const c = await coordenador(env, "chefe@x.com", 1);
  await chamar(env, "POST", "/escala-api/publicar", { t: c.t, corpo: { publicado: ESCALA } });
  const a = await acesso(env, c, "e0", "Ana");
  const t = (await entrar(env, c.codigo, a)).j.token;
  assert.equal((await chamar(env, "POST", "/escala-api/ciente")).s, 401, "sem login não confirma");
  assert.equal((await chamar(env, "POST", "/escala-api/ciente", { t: c.t })).s, 401, "o coordenador não confirma por ninguém");
  assert.equal((await chamar(env, "POST", "/escala-api/ciente", { t })).s, 403, "com senha provisória não confirma");
  await chamar(env, "POST", "/escala-api/senha", { t, corpo: { nova: "minha-senha" } });
  const ver = async () => (await chamar(env, "GET", "/escala-api/coordenador", { t: c.t })).j.acessos[0].ciente;
  assert.equal(await ver(), 0);
  assert.equal((await chamar(env, "POST", "/escala-api/ciente", { t })).s, 200);
  assert.ok((await ver()) > 0);
  assert.equal((await chamar(env, "GET", "/escala-api/minha", { t })).j.ciente, await ver());
  await chamar(env, "POST", "/escala-api/publicar", { t: c.t, corpo: { publicado: ESCALA } });
  assert.equal(await ver(), 0, "escala nova precisa de nova ciência");
});
