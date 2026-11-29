// Confere o projeto que vem do navegador. Só entra o que está nas listas; textos têm tamanho máximo.
// Nunca se aceita HTML, CSS ou SVG de fora: o site e o logo são desenhados pelo servidor (site/criar/modelos.mjs).
import { numeroWhats } from "../catalogo/dados.js";
import { BOTOES, CANTOS, CAPAS, CORES, ESTILOS, FONTES_T, LOGOS, M, MENUS, NF, SUPERFICIES, TODOS, textosDe } from "../../../site/criar/modelos.mjs";

export const MAX_ITENS = 12;
const ID_FOTO = /^f:[a-z0-9]{24}$/;
const COR = /^#[0-9a-f]{6}$/i;
const tem = (o, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
const linha = (v, max) => (typeof v === "string" ? v : "").replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").slice(0, max).trim();
const um = (lista, v, padrao = lista[0]) => (lista.includes(v) ? v : padrao);
const cor = (v, padrao) => (typeof v === "string" && COR.test(v) ? v : padrao);
const indice = (v, n) => Number.isInteger(v) && v >= 0 && v < n;

/** Fotos de exemplo que vêm com os modelos. */
export const FOTOS_DOS_MODELOS = new Set(Object.values(M).flatMap((m) => [m.capa, ...m.itens.map((i) => i.img)]));
/** Tamanho máximo de cada texto do site (o mesmo do editor). */
const TAMANHOS = { olho: 40, titulo: 60, destaque: 40, texto: 140, bt: 22, bt2: 22, menu: 20, lkComo: 20, lkContato: 20, zapTopo: 16, olhoLista: 30, lista: 50, acao: 16, olhoPassos: 30, tPassos: 40, p1t: 24, p1d: 110, p2t: 24, p2d: 110, p3t: 24, p3d: 110, olhoDest: 30, btDest: 24, olhoOrc: 30, tOrc: 40, campo1: 24, campo2: 30, btOrc: 24, tPe: 40, pe: 180, btPe: 26, rodape: 90, saudacao: 120 };

function logoValido(l = {}, modelo) {
  const [tipo, ...resto] = String(l.marca || "").split(":"), v = resto.join(":");
  let marca = "p:0";
  if (tipo === "p" && /^\d{1,2}$/.test(v) && indice(+v, LOGOS.length)) marca = `p:${+v}`;
  else if (tipo === "s" && tem(TODOS, v)) marca = `s:${v}`;
  else if (tipo === "meu") marca = "meu";
  else if (tipo === "env" && ID_FOTO.test(l.enviado || "")) marca = "env";
  return {
    marca, enviado: marca === "env" ? l.enviado : "",
    mi: tem(TODOS, l.mi) ? l.mi : "Loja",
    mf: l.mf === "sem" || (/^\d$/.test(String(l.mf)) && indice(+l.mf, NF.length)) ? String(l.mf) : "0",
    fundoL: um(["Degradê", "Cor única", "Contorno"], l.fundoL),
    ml: um(["Ícone e letras", "Só ícone", "Só letras"], l.ml),
    me: tem(ESTILOS, l.me) ? l.me : "Forte",
    letras: Array.from(linha(l.letras, 8)).slice(0, 4).join(""),
    mc1: cor(l.mc1, "#f4a6e0"), mc2: cor(l.mc2, "#8b7bff"), mc3: cor(l.mc3, "#111016"),
  };
}

/** Devolve { erros, projeto, fotos } — `fotos` são os ids das fotos enviadas que o projeto usa. */
export function normalizarProjeto(d) {
  const erros = [];
  if (!d || typeof d !== "object" || Array.isArray(d)) return { erros: ["Projeto inválido."], projeto: null, fotos: [] };
  const modelo = tem(M, d.modelo) ? d.modelo : "";
  if (!modelo) return { erros: ["Escolha um dos 5 modelos."], projeto: null, fotos: [] };
  const original = textosDe(modelo);
  const t = {};
  for (const [campo, max] of Object.entries(TAMANHOS)) t[campo] = d.t && tem(d.t, campo) ? linha(d.t[campo], max) : original[campo];
  // o recado de exemplo ("aqui entram o seu endereço…") nunca vai ao ar
  if (t.pe === original.pe) t.pe = "";
  const img = (v, padrao) => (FOTOS_DOS_MODELOS.has(v) || ID_FOTO.test(v || "") ? v : padrao);
  const lista = Array.isArray(d.itens) ? d.itens : [];
  if (lista.length > MAX_ITENS) erros.push(`São até ${MAX_ITENS} itens no catálogo.`);
  const itens = lista.slice(0, MAX_ITENS).map((x, i) => ({
    nome: linha(x?.nome, 34), categoria: linha(x?.categoria, 18), desc: linha(x?.desc, 70),
    preco: linha(x?.preco, 10).replace(/[^\d.,]/g, ""), img: img(x?.img, M[modelo].itens[i % M[modelo].itens.length].img),
  })).filter((x) => x.nome);
  if (!itens.length) erros.push("O catálogo precisa de pelo menos um item com nome.");
  const minhaCapa = ID_FOTO.test(d.minhaCapa || "") ? d.minhaCapa : "";
  const capa = d.capa === "minha" && minhaCapa ? "minha" : /^\d$/.test(String(d.capa)) && indice(+d.capa, CAPAS.length) ? String(d.capa) : "foto";
  const projeto = {
    modelo, nome: linha(d.nome, 32), zap: linha(d.zap, 20), t, itens, capa, minhaCapa,
    cor: indice(d.cor, CORES.length) ? d.cor : "orig",
    fonte: tem(FONTES_T, d.fonte) ? d.fonte : "Original",
    menu: um(MENUS, d.menu), sup: um(SUPERFICIES, d.sup), cantos: um(CANTOS, d.cantos), botao: um(BOTOES, d.botao),
    logo: logoValido(d.logo || {}, modelo),
    ident: { nome: linha(d.ident?.nome, 80), doc: linha(d.ident?.doc, 20), endereco: linha(d.ident?.endereco, 140), contato: linha(d.ident?.contato, 80) },
  };
  const fotos = [...new Set([...itens.map((i) => i.img), projeto.minhaCapa, projeto.logo.enviado].filter((x) => ID_FOTO.test(x)).map((x) => x.slice(2)))];
  return { erros, projeto, fotos };
}

/** O que falta para o site poder ir ao ar (salvar incompleto pode; publicar não). */
export function faltaParaPublicar(p) {
  const falta = [];
  if (!p.nome) falta.push("Escreva o nome da loja.");
  if (!numeroWhats(p.zap)) falta.push("Coloque o WhatsApp da loja com DDD.");
  if (p.itens.some((i) => !i.preco)) falta.push("Todos os itens do catálogo precisam de preço.");
  return falta;
}

/** Imagem enviada: só JPEG, PNG ou WEBP de verdade (confere os primeiros bytes) e leve. Devolve { tipo, dados } ou null. */
export const MAX_FOTO = 260_000;
export function imagemValida(base64) {
  if (typeof base64 !== "string") return null;
  const b = base64.replace(/^data:image\/(?:jpeg|png|webp);base64,/, "");
  if (b.length < 40 || b.length > Math.ceil(MAX_FOTO * 4 / 3) || !/^[A-Za-z0-9+/]+={0,2}$/.test(b)) return null;
  let ini;
  try { ini = atob(b.slice(0, 16)); } catch { return null; }
  const tipo = ini.startsWith("\xff\xd8\xff") ? "image/jpeg" : ini.startsWith("\x89PNG\r\n\x1a\n") ? "image/png" : ini.startsWith("RIFF") && ini.slice(8, 12) === "WEBP" ? "image/webp" : "";
  return tipo ? { tipo, dados: b } : null;
}
