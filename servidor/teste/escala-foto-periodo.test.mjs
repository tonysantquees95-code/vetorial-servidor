import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizarEscalaLida, periodoPeloCabecalho } from "../src/escala/foto.js";

const dias = (inicio, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(inicio + "T12:00:00Z") + i * 86_400_000));
const cabecalho = (inicio, n) => dias(inicio, n).map((d) => `${d.getUTCDate()} ${"DSTQQSS"[d.getUTCDay()]}`);

test("título com o mês errado: o cabeçalho manda", () => {
  assert.deepEqual(periodoPeloCabecalho(cabecalho("2026-12-16", 31), "2026-11-16"), { inicio: "2026-12-16", fim: "2027-01-15" });
});

test("título certo continua valendo", () => {
  assert.deepEqual(periodoPeloCabecalho(cabecalho("2026-11-16", 30), "2026-11-16"), { inicio: "2026-11-16", fim: "2026-12-15" });
});

test("cabeçalho ilegível ou que não encaixa: fica o título", () => {
  assert.equal(periodoPeloCabecalho(["a"], "2026-11-16"), null);
  assert.equal(periodoPeloCabecalho(["1 D", "9 S", "2 T", "3 Q", "4 Q", "5 S", "6 S"], "2026-11-16"), null);
});

test("células com o mês do título vão para a data certa", () => {
  const marcas = {};
  for (let d = 16; d <= 30; d++) marcas[`${d}/11`] = "";
  marcas["31/11"] = "CB";
  for (let d = 1; d <= 15; d++) marcas[`${String(d).padStart(2, "0")}/12`] = "";
  marcas["19/11"] = "X";
  marcas["02/12"] = "FF";
  const r = normalizarEscalaLida({ inicio: "2026-11-16", fim: "2026-12-15", cabecalho: cabecalho("2026-12-16", 31), pessoas: [{ nome: "Ana", entrada: "07:00", dias: marcas }] });
  assert.equal(r.inicio, "2026-12-16");
  assert.equal(r.fim, "2027-01-15");
  assert.deepEqual(r.titulo, { inicio: "2026-11-16", fim: "2026-12-15" });
  const c = r.pessoas[0].c;
  assert.equal(c.length, 31);
  assert.equal(c[3], "X");
  assert.equal(c[15], "CB");
  assert.equal(c[17], "FF");
  assert.ok(!c.includes("?"));
});
