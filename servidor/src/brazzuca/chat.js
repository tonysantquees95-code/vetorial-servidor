/**
 * Chat escrito das mesas do Brazzuca: limpeza e filtro. Texto puro, sem banco nem rede.
 *
 * O filtro faz três coisas, nesta ordem:
 *  1. tira o que não é texto (controles, < e >) e limita a 120 caracteres;
 *  2. troca por "•••" o que serve para levar a conversa para fora do jogo: link, e-mail, telefone/número comprido e
 *     "@alguém" (proteção de quem joga, principalmente criança);
 *  3. troca por asteriscos palavrão e ofensa, mesmo escritos com acento trocado, número no lugar de letra,
 *     letras repetidas ("puuuta") ou separadas ("p u t a").
 * A lista é de propósito curta e fácil de ampliar: acrescente o radical em PALAVRAS (mín. 4 letras) ou em EXATAS.
 */
export const MAX_MENSAGEM = 120;

// o texto inteiro precisa ser igual a uma destas
const EXATAS = new Set(["cu", "fdp", "pnc", "vsf", "tnc", "krl", "pqp", "vtnc", "puta", "puto", "foda", "xana", "cuzao", "bicha", "mongol", "corno"]);
// começa com um destes radicais (4 letras ou mais)
const PALAVRAS = [
  "porra", "caralh", "caraio", "merda", "bosta", "buceta", "punheta", "foder", "fodase", "putaria", "putinha", "putona", "puteiro",
  "filhodaputa", "viado", "veado", "baitola", "sapatao", "arrombad", "babaca", "idiota", "imbecil", "retardad", "debiloide",
  "vagabund", "safado", "safada", "desgracad", "negao", "crioulo", "nazist", "estupr", "pedofil", "cacete", "piroca", "mamada",
  "siririca", "xereca", "xoxota", "rabud", "tesao",
];

const MAPA = { á: "a", à: "a", â: "a", ã: "a", ä: "a", é: "e", è: "e", ê: "e", ë: "e", í: "i", ì: "i", î: "i", ï: "i", ó: "o", ò: "o", ô: "o", õ: "o", ö: "o", ú: "u", ù: "u", û: "u", ü: "u", ç: "c", ñ: "n", "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i", "|": "i" };

/** Letra "de verdade" de cada caractere, sem mudar o tamanho do texto (para marcar o trecho no original). */
function base(c) {
  const m = c.toLowerCase();
  return MAPA[m] ?? m;
}

function ehLetraOuNumero(c) { return /[\p{L}\p{N}]/u.test(c); }

function proibida(palavra) {
  if (!palavra) return false;
  if (EXATAS.has(palavra)) return true;
  const sem = palavra.replace(/(.)\1+/g, "$1"); // "puuuta" -> "puta"
  if (sem !== palavra && EXATAS.has(sem)) return true;
  return PALAVRAS.some((p) => (palavra.length >= 4 && palavra.startsWith(p)) || (sem.length >= 4 && sem.startsWith(p.replace(/(.)\1+/g, "$1"))));
}

function mascararPalavrões(t) {
  const letras = Array.from(t);
  const b = letras.map(base);
  const sai = letras.slice();
  // palavras = sequências de letras/números; letras soltas separadas por espaço ou ponto ("p u t a") formam uma só
  const trechos = [];
  let i = 0;
  while (i < letras.length) {
    if (!ehLetraOuNumero(letras[i])) { i++; continue; }
    let j = i;
    while (j < letras.length && ehLetraOuNumero(letras[j])) j++;
    trechos.push([i, j]);
    i = j;
  }
  for (const [a, z] of trechos) if (proibida(b.slice(a, z).join(""))) for (let k = a; k < z; k++) sai[k] = "*";
  // letras separadas: junta trechos de 1 letra seguidos (separados só por espaço, ponto ou traço)
  for (let k = 0; k < trechos.length; k++) {
    if (trechos[k][1] - trechos[k][0] !== 1) continue;
    let fim = k;
    while (fim + 1 < trechos.length && trechos[fim + 1][1] - trechos[fim + 1][0] === 1 && /^[ .\-_,*]{1,2}$/.test(letras.slice(trechos[fim][1], trechos[fim + 1][0]).join(""))) fim++;
    if (fim - k >= 2) {
      const junto = trechos.slice(k, fim + 1).map(([a]) => b[a]).join("");
      if (proibida(junto)) for (let q = k; q <= fim; q++) sai[trechos[q][0]] = "*";
    }
    k = fim;
  }
  return sai.join("");
}

function mascararContato(t) {
  return t
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "•••")
    .replace(/[\w.+-]+\s*(?:@|\(at\)| arroba )\s*[\w-]+(?:\.[\w-]+)+/gi, "•••")
    .replace(/\b[\w-]+\.(?:com|net|org|br|io|me|gg|tv|app|xyz|link|ly|co)\b(?:\/\S*)?/gi, "•••")
    .replace(/(?:\+?\d[\s().-]*){8,}/g, "•••")
    .replace(/(^|\s)@\w{2,}/g, "$1•••")
    .replace(/\b(?:whats(?:app)?|zap|insta(?:gram)?|telegram|discord|snap(?:chat)?)\b\s*[:=@]\s*\S+/gi, "•••");
}

/** Devolve {texto, mudou} ou {erro}. */
export function limparMensagem(bruto) {
  let t = String(bruto ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return { erro: "Escreva alguma coisa." };
  if (t.length > MAX_MENSAGEM) t = Array.from(t).slice(0, MAX_MENSAGEM).join("").trim();
  const original = t;
  t = mascararContato(t);
  t = mascararPalavrões(t);
  if (/^[•*\s]+$/.test(t)) return { erro: "Essa mensagem não pode ser enviada." };
  return { texto: t, mudou: t !== original };
}
