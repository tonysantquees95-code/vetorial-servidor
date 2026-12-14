import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { bancoDeTeste } from "./d1.mjs";
import { contarEtapa, origemLimpa, resumoDoFunil, limparFunil } from "../src/dev/funil.js";

const mk = () => ({ DB: bancoDeTeste() });
const AGORA = Date.UTC(2026, 11, 14, 15, 0, 0);
const DIA = 86400000;

test("funil: origem fora da lista vira outro, vazio vira direto", () => {
  assert.equal(origemLimpa("Instagram"), "instagram");
  assert.equal(origemLimpa(""), "direto");
  assert.equal(origemLimpa(undefined), "direto");
  assert.equal(origemLimpa("<script>"), "outro");
  assert.equal(origemLimpa("fulano@email.com"), "outro");
  assert.equal(origemLimpa("app"), "app");
});

test("funil: soma por dia, etapa e origem e calcula a taxa", async () => {
  const env = mk();
  for (let i = 0; i < 10; i++) await contarEtapa(env, "entrada", "instagram", AGORA);
  for (let i = 0; i < 2; i++) await contarEtapa(env, "cadastro", "instagram", AGORA);
  await contarEtapa(env, "entrada", "google", AGORA - DIA);
  await contarEtapa(env, "cadastro", "app", AGORA);
  assert.equal(await contarEtapa(env, "inventada", "google", AGORA), false);
  await env.DB.prepare("INSERT INTO pagamentos (id, loja, gateway, valor_centavos, pacote, status, criado, atualizado) VALUES ('p1', 'l1', 'mercadopago', 4990, 'venus', 'pago', ?, ?)").bind(AGORA, AGORA).run();
  const r = await resumoDoFunil(env, 7, AGORA);
  assert.equal(r.entradas, 11);
  assert.equal(r.cadastros, 3);
  assert.equal(r.pagamentos, 1);
  const ig = r.origens.find((o) => o.origem === "instagram");
  assert.deepEqual(ig, { origem: "instagram", entradas: 10, cadastros: 2, taxa: 20 });
  assert.equal(r.origens.find((o) => o.origem === "app").taxa, null);
  // série dia a dia: 7 dias, o mais antigo primeiro, dias vazios em zero
  assert.equal(r.serie.length, 7);
  assert.deepEqual(r.serie[6], { dia: "2026-12-14", entradas: 10, cadastros: 3 });
  assert.deepEqual(r.serie[5], { dia: "2026-12-13", entradas: 1, cadastros: 0 });
  assert.deepEqual(r.serie[0], { dia: "2026-12-08", entradas: 0, cadastros: 0 });
  const linhas = JSON.stringify(env.DB._db.prepare("SELECT * FROM funil_diario").all());
  assert.ok(!/@|\d+\.\d+\.\d+\.\d+/.test(linhas)); // só números e nomes de origem
});

test("funil: fora do período não entra e a limpeza apaga o que é muito antigo", async () => {
  const env = mk();
  await contarEtapa(env, "entrada", "google", AGORA - 30 * DIA);
  await contarEtapa(env, "entrada", "google", AGORA - 500 * DIA);
  assert.equal((await resumoDoFunil(env, 7, AGORA)).entradas, 0);
  assert.equal((await resumoDoFunil(env, 31, AGORA)).entradas, 1);
  await limparFunil(env, AGORA);
  assert.equal(env.DB._db.prepare("SELECT COUNT(*) AS n FROM funil_diario").get().n, 1);
});

test("funil: o contador nunca derruba quem chamou", async () => {
  assert.equal(await contarEtapa({ DB: { prepare: () => { throw new Error("banco fora"); } } }, "cadastro", "google", AGORA), false);
  assert.equal(await contarEtapa({}, "cadastro", "google", AGORA), false);
});

test("funil: o site reconhece a origem pelo utm ou pelo site que mandou", () => {
  const ctx = { window: {}, location: { origin: "https://x", pathname: "/", search: "", hostname: "x" }, document: { addEventListener() {}, querySelectorAll: () => [], referrer: "" }, sessionStorage: { getItem: () => "1", setItem() {} }, navigator: {}, URL, URLSearchParams };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../../site/config.js", import.meta.url), "utf8"), ctx);
  const o = (utm, ref) => vm.runInContext(`origemDaVisita(${JSON.stringify(utm)}, ${JSON.stringify(ref)}, "x")`, ctx);
  assert.equal(o("instagram", ""), "instagram");
  assert.equal(o("IG", ""), "instagram");
  assert.equal(o("qualquer", ""), "outro");
  assert.equal(o("", "https://l.instagram.com/?u=abc"), "instagram");
  assert.equal(o("", "https://www.google.com.br/"), "google");
  assert.equal(o("", "https://notgoogle.com/"), "outro");
  assert.equal(o("", "https://x/suite.html"), "direto");
  assert.equal(o("", ""), "direto");
  assert.equal(o("", "https://wa.me/55"), "whatsapp");
});
