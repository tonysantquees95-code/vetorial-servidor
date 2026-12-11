import { test } from "node:test";
import assert from "node:assert/strict";
import { lerEmEtapas, normalizarEscalaLida } from "../src/escala/foto.js";

const NOMES = ["Ana", "Bia", "Caio", "Davi", "Eva", "Fábio"];
const dias = (v) => Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`${16 + i}/11`, v]));
const cab = ["16 Q", "17 Q", "18 S", "19 S", "20 S", "21 D", "22 S"].map((t, i) => `${16 + i} ${"QQSSSDS"[i]}`);

test("lê cabeçalho e nomes primeiro e as linhas em grupos, na ordem da tabela", async () => {
  const pedidos = [];
  const chamar = async (_env, _o, p) => {
    pedidos.push(p.mensagens[0].texto);
    if (p.mensagens[0].texto.startsWith("Leia")) return { texto: JSON.stringify({ inicio: "2026-11-16", fim: "2026-11-22", cabecalho: cab, pessoas: NOMES.map((nome) => ({ nome, entrada: "07:00", saida: "15:20" })) }), modelo: "m" };
    const quem = JSON.parse(/\[.*?\]/.exec(p.mensagens[0].texto)[0]);
    return { texto: JSON.stringify({ pessoas: quem.map((nome) => ({ nome, dias: dias(nome === "Ana" ? "X" : "") })) }), modelo: "m" };
  };
  const r = await lerEmEtapas({}, { mime: "image/jpeg", dados: "x" }, chamar);
  assert.equal(pedidos.length, 3, "1 cabeçalho + 2 grupos de até 4");
  const lida = normalizarEscalaLida(JSON.parse(r.texto));
  assert.deepEqual(lida.pessoas.map((p) => p.nome), NOMES);
  assert.equal(lida.pessoas[0].c[0], "X");
  assert.equal(lida.pessoas[5].c[0], "");
});

test("um grupo que falha vira dúvida só nele; resposta quebrada é repetida uma vez", async () => {
  let quebrou = 0;
  const chamar = async (_env, _o, p) => {
    const t = p.mensagens[0].texto;
    if (t.startsWith("Leia")) return { texto: JSON.stringify({ inicio: "2026-11-16", fim: "2026-11-22", cabecalho: cab, pessoas: NOMES.map((nome) => ({ nome })) }) };
    if (t.includes("Eva")) throw new Error("caiu");
    if (t.includes("Ana") && quebrou++ === 0) return { texto: "{cortado" };
    const quem = JSON.parse(/\[.*?\]/.exec(t)[0]);
    return { texto: JSON.stringify({ pessoas: quem.map((nome) => ({ nome, dias: dias("") })) }) };
  };
  const lida = normalizarEscalaLida(JSON.parse((await lerEmEtapas({}, { mime: "image/jpeg", dados: "x" }, chamar)).texto));
  assert.equal(lida.pessoas.length, 6);
  assert.ok(!lida.pessoas[0].c.includes("?"), "o JSON cortado foi repetido e deu certo");
  assert.ok(lida.pessoas[4].c.every((v) => v === "?") && lida.pessoas[4].torta, "grupo perdido fica todo em dúvida");
});

test("sem cabeçalho legível a leitura falha (quem chama devolve a leitura do dia)", async () => {
  await assert.rejects(lerEmEtapas({}, { mime: "image/jpeg", dados: "x" }, async () => ({ texto: "nada" })));
});
