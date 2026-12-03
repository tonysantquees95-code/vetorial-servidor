import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { registrarLoja } from "../src/loja/lojas.js";
import { tratarLoja } from "../src/loja/rotas.js";
import { financeiro } from "../src/loja/bi.js";

process.removeAllListeners("warning");

async function cenario() {
  const env = { DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123" };
  const { id, token } = await registrarLoja(env, { nome: "Balcão" });
  await env.DB.prepare("INSERT INTO vitrine_itens (loja, sku, nome, preco_centavos, promocao_centavos, estoque, categoria, imagem, descricao, atualizado) VALUES (?, '7', 'Vela', 3000, 2500, 5, '', '', '', 1)").bind(id).run();
  await env.DB.prepare("INSERT INTO produtos (loja, sku, nome, preco_centavos, estoque, atualizado) VALUES (?, 'CANECA', 'Caneca', 4000, 1, 1)").bind(id).run();
  const chamar = async (metodo, caminho, corpo) => {
    const q = new Request("https://x.test" + caminho, { method: metodo, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined });
    const r = await tratarLoja(q, env, { waitUntil() {} }, new URL(q.url), caminho);
    return { status: r.status, ...(await r.json()) };
  };
  const estoques = async () => [
    (await env.DB.prepare("SELECT estoque FROM vitrine_itens WHERE sku = '7'").first()).estoque,
    (await env.DB.prepare("SELECT estoque FROM produtos WHERE sku = 'CANECA'").first()).estoque,
  ];
  return { env, id, chamar, estoques };
}
const venda = (extra = {}) => ({ id: "venda-0001", forma: "Pix", itens: [{ sku: "7", quantidade: 2, precoCentavos: 2250 }, { sku: "CANECA", quantidade: 3, precoCentavos: 4000 }], ...extra });

test("caixa web: lista com o preço de hoje e de onde vem o produto", async () => {
  const { chamar } = await cenario();
  const r = await chamar("GET", "/loja/caixa/produtos");
  assert.deepEqual(r.produtos.map((p) => [p.sku, p.preco, p.cheio, p.origem]), [["CANECA", 4000, 4000, "canal"], ["7", 2500, 3000, "app"]]);
});

test("caixa web: venda baixa o estoque uma única vez e nunca fica negativo", async () => {
  const { env, id, chamar, estoques } = await cenario();
  const a = await chamar("POST", "/loja/caixa/venda", venda());
  assert.equal(a.status, 200);
  assert.equal(a.totalCentavos, 16500);
  assert.deepEqual(await estoques(), [3, 0]);
  const b = await chamar("POST", "/loja/caixa/venda", venda());
  assert.deepEqual([b.repetida, b.numero], [true, a.numero]);
  assert.deepEqual(await estoques(), [3, 0]);
  const pedidos = (await env.DB.prepare("SELECT canal, status, total_centavos, taxa_centavos, criado FROM pedidos WHERE loja = ?").bind(id).all()).results;
  assert.equal(financeiro(pedidos, []).totais.bruto, 16500);
});

test("caixa web: preço acima do catálogo, forma ou quantidade errada não registram nada", async () => {
  const { chamar, estoques } = await cenario();
  assert.equal((await chamar("POST", "/loja/caixa/venda", venda({ itens: [{ sku: "7", quantidade: 1, precoCentavos: 2600 }] }))).codigo, "preco_mudou");
  assert.equal((await chamar("POST", "/loja/caixa/venda", venda({ itens: [{ sku: "7", quantidade: -1, precoCentavos: 2500 }] }))).status, 400);
  assert.equal((await chamar("POST", "/loja/caixa/venda", venda({ itens: [{ sku: "nada", quantidade: 1, precoCentavos: 1 }] }))).status, 409);
  assert.equal((await chamar("POST", "/loja/caixa/venda", venda({ forma: "Fiado" }))).status, 400);
  assert.deepEqual(await estoques(), [5, 1]);
});
