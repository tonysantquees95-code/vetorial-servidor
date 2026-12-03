// Caixa da web e do computador (balcão): os produtos que o servidor conhece e o registro da venda já recebida.
//   GET  /loja/caixa/produtos  → { produtos: [{ sku, nome, preco, cheio, estoque, origem }] }
//   POST /loja/caixa/venda     { id, forma, itens: [{ sku, quantidade, precoCentavos }] }
// A venda baixa o estoque uma única vez (o mesmo `id` repetido não conta de novo), avisa os canais ligados e vai para o Vyntenial.
// Sem cliente, WhatsApp nem CPF: esses dados só existem na tela de quem vendeu.
import { receberEntradas } from "../financas/caixa.js";
import { empurrarEstoque } from "./estoque.js";
import { ErroLoja } from "./lojas.js";

const FORMAS = new Set(["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito"]);
export const canalDoBalcao = (lojaId) => `balcao-${lojaId}`;

/** Os mesmos produtos da vitrine (canais primeiro, depois os enviados pelo app), só os visíveis e com preço. */
export async function produtosDoCaixa(env, loja, listar) {
  const doCanal = new Set((await env.DB.prepare("SELECT sku FROM produtos WHERE loja = ?").bind(loja.id).all()).results.map((p) => p.sku));
  return (await listar(env, loja.id))
    .filter((p) => !p.oculto && p.preco_centavos > 0)
    .map((p) => {
      const promo = p.promocao_centavos > 0 && p.promocao_centavos < p.preco_centavos;
      return { sku: String(p.sku), nome: p.nome, preco: promo ? p.promocao_centavos : p.preco_centavos, cheio: p.preco_centavos, estoque: Number.isFinite(p.estoque) ? p.estoque : null, origem: doCanal.has(p.sku) ? "canal" : "app" };
    });
}

export async function registrarVendaDoCaixa(env, loja, d, listar, agora = Date.now()) {
  const id = String(d?.id ?? "");
  if (!/^[a-zA-Z0-9-]{8,40}$/.test(id)) throw new ErroLoja(400, "venda_invalida", "Venda sem identificação.");
  const forma = String(d.forma ?? "");
  if (!FORMAS.has(forma)) throw new ErroLoja(400, "forma_invalida", "Escolha a forma de pagamento.");
  const pedidos = Array.isArray(d.itens) ? d.itens : [];
  if (!pedidos.length || pedidos.length > 100) throw new ErroLoja(400, "itens_invalidos", "A venda precisa ter de 1 a 100 produtos.");
  const canal = canalDoBalcao(loja.id);
  const jaFoi = () => env.DB.prepare("SELECT id, total_centavos FROM pedidos WHERE canal = ? AND ref = ?").bind(canal, id).first();
  const resposta = (p, repetida, vyntenial) => ({ ok: true, numero: `B${p.id}`, totalCentavos: p.total_centavos, repetida, vyntenial });
  const antes = await jaFoi();
  if (antes) return resposta(antes, true, await mandarAoVyntenial(env, loja, canal, id, antes, agora));

  const catalogo = new Map((await produtosDoCaixa(env, loja, listar)).map((p) => [p.sku, p]));
  const itens = [];
  const vistos = new Set();
  for (const it of pedidos) {
    const p = catalogo.get(String(it?.sku ?? ""));
    if (!p || vistos.has(p.sku)) throw new ErroLoja(409, "produto_mudou", "Um produto saiu do catálogo. Atualize a lista e confira o carrinho.");
    vistos.add(p.sku);
    const q = it.quantidade, preco = it.precoCentavos;
    if (!Number.isInteger(q) || q < 1 || q > 9999) throw new ErroLoja(400, "quantidade_invalida", "Quantidade inválida.");
    // o preço pode ter desconto (Pix), mas nunca passa do preço do catálogo
    if (!Number.isInteger(preco) || preco < 1 || preco > p.preco) throw new ErroLoja(409, "preco_mudou", `O preço de ${p.nome} mudou. Atualize a lista e confira o carrinho.`);
    itens.push({ ref: p.sku, sku: p.sku, nome: p.nome, quantidade: q, preco_centavos: preco, forma, origem: p.origem });
  }
  const total = itens.reduce((s, i) => s + i.quantidade * i.preco_centavos, 0);

  const ordens = [env.DB.prepare("INSERT INTO pedidos (loja, canal, ref, status, total_centavos, taxa_centavos, itens, criado, atualizado) VALUES (?, ?, ?, 'pago', ?, 0, ?, ?, ?)")
    .bind(loja.id, canal, id, total, JSON.stringify(itens), agora, agora)];
  const empurrar = [];
  for (const [n, i] of itens.entries()) {
    if (i.origem === "canal") {
      const p = await env.DB.prepare("SELECT id FROM produtos WHERE loja = ? AND sku = ?").bind(loja.id, i.sku).first();
      empurrar.push(p.id);
      ordens.push(env.DB.prepare("UPDATE produtos SET estoque = MAX(0, estoque - ?), atualizado = ? WHERE id = ?").bind(i.quantidade, agora, p.id));
      ordens.push(env.DB.prepare("INSERT OR IGNORE INTO eventos_estoque (chave, loja, canal, tipo, produto, quantidade, criado) VALUES (?, ?, ?, 'venda', ?, ?, ?)")
        .bind(`venda:${canal}:${id}:${n}`, loja.id, canal, p.id, i.quantidade, agora));
    } else {
      ordens.push(env.DB.prepare("UPDATE vitrine_itens SET estoque = MAX(0, estoque - ?), atualizado = ? WHERE loja = ? AND sku = ?").bind(i.quantidade, agora, loja.id, i.sku));
    }
  }
  try {
    await env.DB.batch(ordens); // tudo ou nada: se a mesma venda chegar duas vezes juntas, a segunda não baixa nada
  } catch (e) {
    const outra = await jaFoi();
    if (outra) return resposta(outra, true, false);
    throw e;
  }
  for (const produto of empurrar) await empurrarEstoque(env, produto);
  const venda = await jaFoi();
  return resposta(venda, false, await mandarAoVyntenial(env, loja, canal, id, venda, agora));
}

/** Falha aqui não desfaz a venda; repetir o envio da mesma venda tenta de novo (o Vyntenial não conta duas vezes). */
async function mandarAoVyntenial(env, loja, canal, id, venda, agora) {
  try {
    const u = await env.DB.prepare("SELECT id FROM usuarios WHERE loja = ?").bind(loja.matriz || loja.id).first();
    if (!u) return false;
    const r = await receberEntradas(env, u.id, [{ ref: `web:${id}`, tipo: "entrada", valorCentavos: venda.total_centavos, cliente: "Cliente do balcão", pedido: `B${venda.id}`, quando: agora }], agora);
    return r.novos + r.repetidos > 0;
  } catch (e) {
    console.error("caixa web vyntenial", e && e.stack ? e.stack : e);
    return false;
  }
}
