// Ponte do Orbit (fase 1): chaves, aprovação de aparelho, área de transferência e arquivos cifrados.
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto as wc } from "node:crypto";
import { bancoDeTeste } from "./d1.mjs";
import worker from "../src/index.js";
import { PARTE, chaveValida, envelopeValido } from "../src/one/ponte.js";

process.removeAllListeners("warning");
const B = "https://v.test";
const execCtx = { waitUntil: (p) => p?.catch?.(() => {}) };
const disp = (n) => ({ id: `aparelho-${n}-xxxxxxxx`, nome: `A${n}`, plataforma: "web" });
const env = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123", ORIGENS_PERMITIDAS: "https://app.exemplo" });
const b64 = (u8) => Buffer.from(u8).toString("base64");

async function chamar(e, metodo, caminho, { t, corpo, bruto, ip = "1.1.1.1" } = {}) {
  const r = await worker.fetch(new Request(B + caminho, {
    method: metodo,
    headers: { "content-type": bruto ? "application/octet-stream" : "application/json", "cf-connecting-ip": ip, ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: bruto ?? (corpo ? JSON.stringify(corpo) : undefined),
  }), e, execCtx);
  if ((r.headers.get("content-type") || "").includes("octet-stream")) return { s: r.status, bytes: new Uint8Array(await r.arrayBuffer()) };
  const tx = await r.text();
  let j = null; try { j = JSON.parse(tx); } catch { /* */ }
  return { s: r.status, j };
}
async function entrar(e, email, n, { nova = true, app = "marvin" } = {}) {
  if (nova) {
    const c = await chamar(e, "POST", "/id/cadastrar", { corpo: { email, senha: "senha-forte-123", nome: email, dispositivo: disp(n + 20) }, ip: `8.8.${n}.1` });
    assert.ok(c.j?.token, JSON.stringify(c.j));
  }
  const r = await chamar(e, "POST", "/id/entrar", { corpo: { email, senha: "senha-forte-123", nome: email, app, dispositivo: disp(n) }, ip: `9.9.${n}.1` });
  assert.ok(r.j?.token, JSON.stringify(r.j));
  return r.j.token;
}
const presenca = (e, t, tipo = "celular", nome = "Moto") => chamar(e, "POST", "/id/one/orbit", { t, corpo: { tipo, nome } });

async function parDeChaves() {
  const k = await wc.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  return { k, pub: b64(new Uint8Array(await wc.subtle.exportKey("spki", k.publicKey))) };
}
/** Envelope como os apps fazem: ECDH + HKDF + AES-GCM, aad = chave pública do novo aparelho. */
async function envelope(meu, pubDoNovo, chaveConta) {
  const pub = await wc.subtle.importKey("spki", Buffer.from(pubDoNovo, "base64"), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const seg = await wc.subtle.deriveBits({ name: "ECDH", public: pub }, meu.k.privateKey, 256);
  const hk = await wc.subtle.importKey("raw", seg, "HKDF", false, ["deriveKey"]);
  const aes = await wc.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("vetorial-orbit-ponte-v1"), info: new TextEncoder().encode("chave-da-conta") }, hk, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const iv = wc.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await wc.subtle.encrypt({ name: "AES-GCM", iv, additionalData: Buffer.from(pubDoNovo, "base64") }, aes, chaveConta));
  return JSON.stringify({ v: 1, de: meu.pub, iv: b64(iv), ct: b64(ct) });
}

/** Dois aparelhos da mesma conta com a ponte ligada nos dois. */
async function ligados(e) {
  const pc = await entrar(e, "a@x.com", 1);
  const cel = await entrar(e, "a@x.com", 2, { nova: false });
  await presenca(e, pc, "pc", "PC do Toni");
  const p0 = await presenca(e, cel);
  const idPc = p0.j.aparelhos.find((x) => !x.este).id, idCel = p0.j.aparelhos.find((x) => x.este).id;
  const kPc = await parDeChaves(), kCel = await parDeChaves();
  const l1 = await chamar(e, "POST", "/id/one/orbit/ponte", { t: pc, corpo: { chave: kPc.pub } });
  assert.equal(l1.j.estado, "ligada");
  assert.equal(l1.j.primeiro, true);
  const l2 = await chamar(e, "POST", "/id/one/orbit/ponte", { t: cel, corpo: { chave: kCel.pub } });
  assert.equal(l2.j.estado, "esperando");
  assert.equal(l2.j.primeiro, false);
  const conta = wc.getRandomValues(new Uint8Array(32));
  const ap = await chamar(e, "POST", "/id/one/orbit/ponte/aprovar", { t: pc, corpo: { dispositivo: idCel, envelope: await envelope(kPc, kCel.pub, conta) } });
  assert.equal(ap.s, 200, JSON.stringify(ap.j));
  return { pc, cel, idPc, idCel, kPc, kCel, conta };
}

test("só aceita chave pública P-256 de verdade e envelope no formato", async () => {
  const k = await parDeChaves();
  assert.equal(await chaveValida(k.pub), k.pub);
  for (const ruim of ["", "abc", b64(new Uint8Array(91)), k.pub.slice(0, -4), "<script>alert(1)</script>"]) assert.equal(await chaveValida(ruim), null, ruim);
  assert.equal(envelopeValido("{}"), null);
  assert.equal(envelopeValido(JSON.stringify({ v: 1, de: k.pub, iv: b64(new Uint8Array(12)), ct: b64(new Uint8Array(48)), extra: "x" })) !== null, true);
  assert.equal(envelopeValido(JSON.stringify({ v: 1, de: k.pub, iv: b64(new Uint8Array(11)), ct: b64(new Uint8Array(48)) })), null);
});

test("primeiro aparelho liga sozinho; o segundo espera, aparece como pedido e recebe o envelope", async () => {
  const e = env();
  const pc = await entrar(e, "a@x.com", 1);
  const cel = await entrar(e, "a@x.com", 2, { nova: false });
  await presenca(e, pc, "pc", "PC do Toni");
  const p0 = await presenca(e, cel);
  const idCel = p0.j.aparelhos.find((x) => x.este).id;
  assert.equal(p0.j.ponte.estado, "desligada");
  const kPc = await parDeChaves(), kCel = await parDeChaves();
  assert.equal((await chamar(e, "POST", "/id/one/orbit/ponte", { t: pc, corpo: { chave: "nada" } })).s, 400);
  await chamar(e, "POST", "/id/one/orbit/ponte", { t: pc, corpo: { chave: kPc.pub } });
  await chamar(e, "POST", "/id/one/orbit/ponte", { t: cel, corpo: { chave: kCel.pub } });
  // quem espera não aprova ninguém
  const idPc = p0.j.aparelhos.find((x) => !x.este).id;
  assert.equal((await chamar(e, "POST", "/id/one/orbit/ponte/aprovar", { t: cel, corpo: { dispositivo: idPc, envelope: await envelope(kCel, kPc.pub, new Uint8Array(32)) } })).s, 403);
  const vPc = await presenca(e, pc, "pc", "PC do Toni");
  assert.deepEqual(vPc.j.ponte.pedidos.map((x) => [x.id, x.chave, x.nome]), [[idCel, kCel.pub, "Moto"]]);
  assert.equal(vPc.j.aparelhos.find((x) => x.id === idCel).ponte, "esperando");
  const vCel = await presenca(e, cel);
  assert.equal(vCel.j.ponte.estado, "esperando");
  assert.equal(vCel.j.ponte.envelope, null);
  assert.equal(vCel.j.ponte.pedidos.length, 0, "quem espera não vê pedidos");
  assert.equal((await chamar(e, "POST", "/id/one/orbit/ponte/aprovar", { t: pc, corpo: { dispositivo: idCel, envelope: "{}" } })).s, 400);
  const env1 = await envelope(kPc, kCel.pub, new Uint8Array(32).fill(7));
  assert.equal((await chamar(e, "POST", "/id/one/orbit/ponte/aprovar", { t: pc, corpo: { dispositivo: idCel, envelope: env1 } })).s, 200);
  const depois = await presenca(e, cel);
  assert.equal(depois.j.ponte.estado, "ligada");
  assert.equal(depois.j.ponte.envelope, env1);
  // de novo com a mesma chave não muda nada
  assert.equal((await chamar(e, "POST", "/id/one/orbit/ponte", { t: cel, corpo: { chave: kCel.pub } })).j.estado, "ligada");
});

test("recusar tira o pedido; outra conta não vê nem aprova", async () => {
  const e = env();
  const pc = await entrar(e, "a@x.com", 1);
  const cel = await entrar(e, "a@x.com", 2, { nova: false });
  const outra = await entrar(e, "b@x.com", 3);
  await presenca(e, pc, "pc");
  const idCel = (await presenca(e, cel)).j.aparelhos.find((x) => x.este).id;
  await presenca(e, outra, "pc");
  const kPc = await parDeChaves(), kCel = await parDeChaves(), kOutra = await parDeChaves();
  await chamar(e, "POST", "/id/one/orbit/ponte", { t: pc, corpo: { chave: kPc.pub } });
  await chamar(e, "POST", "/id/one/orbit/ponte", { t: cel, corpo: { chave: kCel.pub } });
  const lo = await chamar(e, "POST", "/id/one/orbit/ponte", { t: outra, corpo: { chave: kOutra.pub } });
  assert.equal(lo.j.estado, "ligada", "a outra conta tem a ponte dela");
  assert.equal(lo.j.pedidos.length, 0);
  const ap = await chamar(e, "POST", "/id/one/orbit/ponte/aprovar", { t: outra, corpo: { dispositivo: idCel, envelope: await envelope(kOutra, kCel.pub, new Uint8Array(32)) } });
  assert.equal(ap.s, 404);
  assert.equal((await presenca(e, cel)).j.ponte.estado, "esperando");
  assert.equal((await chamar(e, "POST", "/id/one/orbit/ponte/recusar", { t: pc, corpo: { dispositivo: idCel } })).j.ok, true);
  assert.equal((await presenca(e, cel)).j.ponte.estado, "desligada");
});

test("área de transferência cifrada só vai entre aparelhos com a ponte ligada", async () => {
  const e = env();
  const { pc, cel, idPc, idCel } = await ligados(e);
  const cifrado = b64(wc.getRandomValues(new Uint8Array(60)));
  const r = await chamar(e, "POST", "/id/one/orbit/envios", { t: pc, corpo: { para: idCel, tipo: "area", conteudo: cifrado } });
  assert.equal(r.s, 200, JSON.stringify(r.j));
  const v = await presenca(e, cel);
  assert.deepEqual(v.j.envios.map((x) => [x.tipo, x.conteudo]), [["area", cifrado]]);
  assert.equal((await chamar(e, "POST", "/id/one/orbit/envios", { t: pc, corpo: { para: idCel, tipo: "area", conteudo: "texto aberto não" } })).s, 400);
  // o celular desliga a ponte: nada cifrado vai mais para ele
  await chamar(e, "DELETE", "/id/one/orbit/ponte", { t: cel });
  assert.equal((await chamar(e, "POST", "/id/one/orbit/envios", { t: pc, corpo: { para: idCel, tipo: "area", conteudo: cifrado } })).s, 409);
  assert.equal((await chamar(e, "POST", "/id/one/orbit/envios", { t: cel, corpo: { para: idPc, tipo: "area", conteudo: cifrado } })).s, 409);
});

test("arquivo sobe em partes, só quem recebe baixa, e some ao receber", async () => {
  const e = env();
  const { pc, cel, idPc, idCel } = await ligados(e);
  const total = PARTE + 100;
  const parte1 = wc.getRandomValues(new Uint8Array(65536));
  const p1 = new Uint8Array(PARTE); for (let i = 0; i < PARTE; i += 65536) p1.set(parte1.subarray(0, Math.min(65536, PARTE - i)), i);
  const p2 = wc.getRandomValues(new Uint8Array(100));
  const novo = await chamar(e, "POST", "/id/one/orbit/arquivos", { t: cel, corpo: { para: idPc, bytes: total } });
  assert.equal(novo.s, 200, JSON.stringify(novo.j));
  assert.equal(novo.j.partes, 2);
  const id = novo.j.id;
  assert.equal((await chamar(e, "PUT", `/id/one/orbit/arquivos/${id}/2`, { t: cel, bruto: new Uint8Array(99) })).s, 400, "tamanho errado");
  assert.equal((await chamar(e, "PUT", `/id/one/orbit/arquivos/${id}/3`, { t: cel, bruto: p2 })).s, 400, "parte que não existe");
  assert.equal((await chamar(e, "PUT", `/id/one/orbit/arquivos/${id}/2`, { t: pc, bruto: p2 })).s, 404, "só quem manda sobe partes");
  assert.equal((await chamar(e, "PUT", `/id/one/orbit/arquivos/${id}/2`, { t: cel, bruto: p2 })).s, 200);
  const meta = b64(wc.getRandomValues(new Uint8Array(80)));
  const cedo = await chamar(e, "POST", "/id/one/orbit/envios", { t: cel, corpo: { para: idPc, tipo: "arquivo", conteudo: meta, arquivo: id } });
  assert.equal(cedo.s, 409, "faltou a parte 1");
  assert.equal((await chamar(e, "GET", `/id/one/orbit/arquivos/${id}/2`, { t: pc })).s, 409, "ainda chegando");
  assert.equal((await chamar(e, "PUT", `/id/one/orbit/arquivos/${id}/1`, { t: cel, bruto: p1 })).s, 200);
  const env1 = await chamar(e, "POST", "/id/one/orbit/envios", { t: cel, corpo: { para: idPc, tipo: "arquivo", conteudo: meta, arquivo: id } });
  assert.equal(env1.s, 200, JSON.stringify(env1.j));
  const v = await presenca(e, pc, "pc");
  const recebido = v.j.envios.find((x) => x.tipo === "arquivo");
  assert.equal(recebido.arquivo, id);
  assert.equal(recebido.conteudo, meta);
  const b1 = await chamar(e, "GET", `/id/one/orbit/arquivos/${id}/1`, { t: pc });
  const b2 = await chamar(e, "GET", `/id/one/orbit/arquivos/${id}/2`, { t: pc });
  assert.deepEqual(b1.bytes, p1);
  assert.deepEqual(b2.bytes, p2);
  assert.equal((await chamar(e, "GET", `/id/one/orbit/arquivos/${id}/1`, { t: cel })).s, 404, "quem mandou não baixa");
  const outra = await entrar(e, "b@x.com", 3);
  assert.equal((await chamar(e, "GET", `/id/one/orbit/arquivos/${id}/1`, { t: outra })).s, 404, "outra conta não baixa");
  assert.equal((await chamar(e, "DELETE", `/id/one/orbit/envios/${recebido.id}`, { t: pc })).j.ok, true);
  assert.equal((await chamar(e, "GET", `/id/one/orbit/arquivos/${id}/1`, { t: pc })).s, 404, "sumiu ao receber");
  assert.equal(e.DB._db.prepare("SELECT COUNT(*) n FROM one_pedacos").get().n, 0);
  void idCel;
});

test("limites: arquivo grande, cota da conta e ponte desligada", async () => {
  const e = env();
  const { cel, idPc } = await ligados(e);
  assert.equal((await chamar(e, "POST", "/id/one/orbit/arquivos", { t: cel, corpo: { para: idPc, bytes: 26 * PARTE } })).s, 413);
  assert.equal((await chamar(e, "POST", "/id/one/orbit/arquivos", { t: cel, corpo: { para: idPc, bytes: 0 } })).s, 400);
  for (let i = 0; i < 4; i++) assert.equal((await chamar(e, "POST", "/id/one/orbit/arquivos", { t: cel, corpo: { para: idPc, bytes: 25 * PARTE - 1000 } })).s, 200);
  assert.equal((await chamar(e, "POST", "/id/one/orbit/arquivos", { t: cel, corpo: { para: idPc, bytes: 2 * PARTE } })).s, 429);
  // arquivo que não terminou de subir some depois de 2 horas
  e.DB._db.prepare("UPDATE one_arquivos SET criado = criado - 3 * 3600000").run();
  assert.equal((await chamar(e, "POST", "/id/one/orbit/arquivos", { t: cel, corpo: { para: idPc, bytes: 2 * PARTE } })).s, 200);
});

test("remover o aparelho apaga a ponte e os arquivos dele", async () => {
  const e = env();
  const { pc, cel, idCel, idPc } = await ligados(e);
  const novo = await chamar(e, "POST", "/id/one/orbit/arquivos", { t: cel, corpo: { para: idPc, bytes: 100 } });
  await chamar(e, "PUT", `/id/one/orbit/arquivos/${novo.j.id}/1`, { t: cel, bruto: new Uint8Array(100) });
  assert.equal((await chamar(e, "DELETE", `/id/one/orbit/aparelhos/${idCel}`, { t: pc })).j.ok, true);
  assert.equal(e.DB._db.prepare("SELECT COUNT(*) n FROM one_ponte WHERE dispositivo = ?").get(idCel).n, 0);
  assert.equal(e.DB._db.prepare("SELECT COUNT(*) n FROM one_arquivos").get().n, 0);
  assert.equal(e.DB._db.prepare("SELECT COUNT(*) n FROM one_pedacos").get().n, 0);
});

test("quem esperava vira o primeiro se o único aparelho aprovado saiu da conta", async () => {
  const e = env();
  const pc = await entrar(e, "a@x.com", 1);
  const cel = await entrar(e, "a@x.com", 2, { nova: false });
  await presenca(e, pc, "pc"); await presenca(e, cel);
  const kPc = await parDeChaves(), kCel = await parDeChaves();
  await chamar(e, "POST", "/id/one/orbit/ponte", { t: pc, corpo: { chave: kPc.pub } });
  assert.equal((await chamar(e, "POST", "/id/one/orbit/ponte", { t: cel, corpo: { chave: kCel.pub } })).j.estado, "esperando");
  await chamar(e, "POST", "/id/sair", { t: pc });
  const r = await chamar(e, "POST", "/id/one/orbit/ponte", { t: cel, corpo: { chave: kCel.pub } });
  assert.equal(r.j.estado, "ligada");
  assert.equal(r.j.primeiro, true);
});
