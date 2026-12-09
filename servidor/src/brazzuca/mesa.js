/**
 * Mesa online do Brazzuca (de 2 a 4 pessoas, cada uma no seu celular). Só regras, sem banco nem rede.
 *
 * Três modelos de jogo:
 *  - "alterna": Velha, Damas e Xadrez (2 pessoas, vez alternada). O servidor confere de quem é a vez e a forma de cada
 *    lance; a Velha ele confere inteira. Em Damas e Xadrez os DOIS aparelhos aplicam as regras das peças.
 *  - "vez": Dominó, Memória, Vira Cor, Truco, Jong. A mão de cartas/pedras sai de uma semente que os aparelhos
 *    conhecem; o servidor guarda a lista de lances (só números), confere quem joga e passa a vez para o `nv` que o lance
 *    declara. `r` abre uma rodada (e diz quem começa), `z` marca o fim da rodada (ninguém joga até o próximo `r`).
 *  - "livre": Sudoku, Encaixa Números, Caça-palavras. Todos jogam NA MESMA grade (a semente) ao mesmo tempo, sem vez:
 *    cada lance entra na lista na ordem em que chega e os aparelhos aplicam na mesma ordem (casa já preenchida = o
 *    primeiro que chegou levou). Vence quem somar mais pontos quando a grade fecha (`finalizar`, dois aparelhos iguais).
 *  - "corrida": Paciência e Forca. Cada um joga o mesmo desafio (a semente) no seu tabuleiro; quem avisa primeiro que
 *    terminou vence. `g` é o progresso (0 a 100), `x` é "fiquei de fora".
 * O resultado dos jogos de "alterna" e de "vez" só vale quando dois aparelhos dizem o mesmo (`finalizar`), ou quando
 * o outro some (`sumiu`). Em mesa de 4 com duplas (Dominó) o resultado é a equipe (0 = lugares 0 e 2; 1 = lugares 1 e 3).
 */
export const JOGOS = {
  velha: { nome: "Jogo da Velha", modelo: "alterna", lugares: [2] },
  damas: { nome: "Damas", modelo: "alterna", lugares: [2] },
  xadrez: { nome: "Xadrez", modelo: "alterna", lugares: [2] },
  domino: { nome: "Dominó", modelo: "vez", lugares: [2, 4], equipes: true },
  memoria: { nome: "Memória", modelo: "vez", lugares: [2, 3, 4] },
  viracor: { nome: "Vira Cor", modelo: "vez", lugares: [2, 3, 4] },
  truco: { nome: "Truco", modelo: "vez", lugares: [2] },
  jong: { nome: "Jong", modelo: "vez", lugares: [2] },
  sudoku: { nome: "Sudoku", modelo: "livre", lugares: [2, 3, 4] },
  numeros: { nome: "Encaixa Números", modelo: "livre", lugares: [2, 3, 4] },
  caca: { nome: "Caça-palavras", modelo: "livre", lugares: [2, 3, 4] },
  paciencia: { nome: "Paciência", modelo: "corrida", lugares: [2, 3, 4] },
  forca: { nome: "Forca", modelo: "corrida", lugares: [2, 3, 4] },
};
export const FRASES = [
  "Boa jogada!", "Calma que eu penso...", "Vamos de novo?", "Essa doeu!", "Que sorte!", "Bora!",
  "Valeu pela partida!", "Tá difícil, hein", "Cuidado aí", "Vai com calma", "Gostei!", "Já volto, um minuto",
];
export const SUMIU_MS = 90_000;
export const CHAT_INTERVALO_MS = 1500;
const LIMITE_LANCES_LIVRE = 1500;
const LINHAS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const casa = (x, max) => Number.isInteger(x) && x >= 0 && x < max;

export function limparNome(n) {
  return String(n ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
}

const cheios = (n, v) => Array(n).fill(v);

export function novaMesa(jogo, usuario, nome, semente, lugares = 2) {
  const J = JOGOS[jogo];
  if (!J) return { erro: "Esse jogo ainda não tem modo online." };
  if (!J.lugares.includes(lugares)) return { erro: `${J.nome} não tem mesa para ${lugares} pessoas.` };
  const eq = !!J.equipes && lugares === 4;
  return {
    estado: {
      jogo, max: lugares, eq, jogadores: [{ u: usuario, nome: limparNome(nome) || "Jogador" }], comecou: false,
      primeiro: 0, vez: J.modelo === "alterna" ? 0 : -1, lances: [], fim: null, relatos: {},
      placar: cheios(eq ? 3 : lugares + 1, 0), rodada: 1, rq: 0,
      revanche: cheios(lugares, false), frases: [], fn: 0, semente, saiu: cheios(lugares, false),
      fora: cheios(lugares, false), prog: cheios(lugares, 0), chat: [], cn: 0, cl: {},
    },
  };
}

/** Mesas guardadas antes do modo de 3 e 4 pessoas não têm esses campos. */
export function normalizar(e) {
  if (!e.max) e.max = 2;
  if (e.eq === undefined) e.eq = false;
  for (const [k, v] of [["rq", 0], ["cn", 0]]) if (e[k] === undefined) e[k] = v;
  for (const k of ["saiu", "fora", "revanche"]) if (!Array.isArray(e[k])) e[k] = cheios(e.max, false);
  if (!Array.isArray(e.prog)) e.prog = cheios(e.max, 0);
  if (!Array.isArray(e.chat)) e.chat = [];
  if (!e.cl) e.cl = {};
  return e;
}

export const assento = (e, usuario) => e.jogadores.findIndex((j) => j.u === usuario);

export function entrar(e, usuario, nome) {
  const ja = assento(e, usuario);
  if (ja >= 0) return { ok: true, nada: true, assento: ja };
  if (e.jogadores.length >= e.max) return { erro: "Essa mesa já está cheia." };
  const orig = limparNome(nome) || "Jogador";
  let n = orig;
  const usados = new Set(e.jogadores.map((j) => j.nome.toLowerCase()));
  for (let k = 2; usados.has(n.toLowerCase()); k++) n = orig.slice(0, 14) + " " + k;
  e.jogadores.push({ u: usuario, nome: n });
  e.comecou = e.jogadores.length === e.max;
  return { ok: true, assento: e.jogadores.length - 1 };
}

function tabuleiroDaVelha(e) {
  const b = Array(9).fill(null);
  for (const l of e.lances) b[l.m] = l.s;
  return b;
}

/** Lance dos jogos de "vez": só números (ou listas curtas de números), chaves de 1 a 3 letras. */
export function limparLance(m) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  const chaves = Object.keys(m);
  if (chaves.length === 0 || chaves.length > 8) return null;
  const o = {};
  for (const k of chaves) {
    if (!/^[a-z]{1,3}$/.test(k)) return null;
    const v = m[k];
    if (Number.isInteger(v) && v >= -1 && v <= 1000) o[k] = v;
    else if (Array.isArray(v) && v.length <= 12 && v.every((x) => Number.isInteger(x) && x >= -1 && x <= 1000)) o[k] = v.slice();
    else return null;
  }
  return o;
}

const seguinte = (e, de) => {
  for (let i = 1; i <= e.max; i++) { const s = (de + i) % e.max; if (!e.fora[s]) return s; }
  return -1;
};

export function jogar(e, seat, n, m) {
  if (!e.comecou) return { erro: "Espere a outra pessoa entrar." };
  if (e.fim) return { erro: "A partida já terminou." };
  const J = JOGOS[e.jogo];
  if (!J) return { erro: "Esse jogo ainda não tem modo online." };

  if (J.modelo === "corrida") {
    if (e.fora[seat]) return { erro: "Você já saiu desta rodada." };
    if (m && typeof m === "object" && Number.isInteger(m.g) && m.g >= 0 && m.g <= 100) {
      if (m.g <= e.prog[seat]) return { ok: true, nada: true };
      e.prog[seat] = m.g;
      return { ok: true };
    }
    if (m && typeof m === "object" && m.x === 1) {
      e.fora[seat] = true;
      if (e.fora.every(Boolean)) acabar(e, -1, "todos");
      return { ok: true };
    }
    return { erro: "Lance inválido." };
  }

  if (J.modelo === "livre") {
    const l = limparLance(m);
    if (!l || l.o !== undefined || l.r !== undefined) return { erro: "Lance inválido." };
    if (e.lances.length >= LIMITE_LANCES_LIVRE) return { erro: "A partida ficou longa demais." };
    e.lances.push({ s: seat, m: l });
    return { ok: true };
  }

  if (J.modelo === "vez") {
    const l = limparLance(m);
    if (!l) return { erro: "Lance inválido." };
    if (l.o !== undefined) return { erro: "Lance inválido." };
    if (l.r !== undefined) { // abre a rodada; os dois aparelhos mandam o mesmo, vale o primeiro
      if (!Number.isInteger(l.r) || l.r !== e.rq + 1) return { ok: true, nada: true };
      if (!casa(l.nv, e.max) || e.fora[l.nv]) return { erro: "Lance inválido." };
      if (e.rq > 0 && e.vez !== -1) return { erro: "A rodada ainda não acabou." };
      e.rq++;
      e.lances.push({ s: seat, m: l });
      e.vez = l.nv;
      return { ok: true };
    }
    if (e.vez < 0) return { erro: "Espere a rodada começar." };
    if (seat !== e.vez) return { erro: "Não é a sua vez." };
    if (n !== e.lances.length) return { erro: "Sua tela estava atrasada. Já atualizei.", atrasada: true };
    const fimDaRodada = l.z === 1;
    if (!fimDaRodada && (!casa(l.nv, e.max) || e.fora[l.nv])) return { erro: "Lance inválido." };
    e.lances.push({ s: seat, m: l });
    e.vez = fimDaRodada ? -1 : l.nv;
    return { ok: true };
  }

  if (seat !== e.vez) return { erro: "Não é a sua vez." };
  if (n !== e.lances.length) return { erro: "Sua tela estava atrasada. Já atualizei.", atrasada: true };
  if (e.jogo === "velha") {
    if (!casa(m, 9)) return { erro: "Casa inválida." };
    const b = tabuleiroDaVelha(e);
    if (b[m] !== null) return { erro: "Essa casa já está ocupada." };
    e.lances.push({ s: seat, m });
    b[m] = seat;
    const w = LINHAS.find((l) => l.every((i) => b[i] === seat));
    if (w) acabar(e, seat, "trinca");
    else if (b.every((x) => x !== null)) acabar(e, -1, "velha");
    else e.vez = 1 - seat;
    return { ok: true };
  }
  if (e.jogo === "damas") {
    const ok = m && typeof m === "object" && casa(m.f, 64) && Array.isArray(m.p) && m.p.length >= 1 && m.p.length <= 12 && m.p.every((x) => casa(x, 64));
    if (!ok) return { erro: "Lance inválido." };
    e.lances.push({ s: seat, m: { f: m.f, p: m.p.slice() } });
  } else if (e.jogo === "xadrez") {
    const ok = m && typeof m === "object" && casa(m.f, 64) && casa(m.t, 64) && m.f !== m.t && (m.p === undefined || ["q", "r", "b", "n"].includes(m.p));
    if (!ok) return { erro: "Lance inválido." };
    e.lances.push({ s: seat, m: m.p ? { f: m.f, t: m.t, p: m.p } : { f: m.f, t: m.t } });
  } else return { erro: "Esse jogo ainda não tem modo online." };
  e.vez = 1 - seat;
  return { ok: true };
}

function acabar(e, v, motivo) {
  if (e.fim) return;
  e.fim = { v, motivo };
  e.placar[v < 0 ? e.placar.length - 1 : v]++;
}

/**
 * Quem ganhou, dito por cada aparelho (assento, ou equipe na mesa de 4 com duplas; -1 = empate). Vale quando dois
 * aparelhos dizem o mesmo; se todos já disseram e ninguém concorda, é empate. Na corrida vence quem avisa primeiro.
 */
export function finalizar(e, seat, v, agora) {
  if (!e.comecou || e.fim) return { ok: true, nada: true };
  const J = JOGOS[e.jogo];
  if (J.modelo === "corrida") {
    if (e.fora[seat]) return { erro: "Você já saiu desta rodada." };
    acabar(e, seat, "chegou");
    return { ok: true };
  }
  if (e.jogo === "velha") return { ok: true, nada: true }; // o servidor já decide sozinho
  const topo = e.eq ? 1 : e.max - 1;
  if (!Number.isInteger(v) || v < -1 || v > topo || e.lances.length < 1) return { erro: "Resultado inválido." };
  e.relatos[seat] = { v, em: agora };
  const contagem = {};
  for (const r of Object.values(e.relatos)) contagem[r.v] = (contagem[r.v] || 0) + 1;
  const certo = Object.keys(contagem).find((k) => contagem[k] >= 2);
  if (certo !== undefined) acabar(e, Number(certo), "confirmado");
  else if (Object.keys(e.relatos).length >= e.max) acabar(e, -1, "divergencia");
  return { ok: true };
}

/** Tira a pessoa da partida: em duelo e em dupla o outro lado vence; em mesa de 3 ou 4 os demais seguem. */
function tirar(e, alvo, motivo) {
  if (e.fim || e.fora[alvo]) return;
  if (e.max === 2) return acabar(e, 1 - alvo, motivo);
  if (e.eq) return acabar(e, 1 - (alvo % 2), motivo);
  e.fora[alvo] = true;
  const resta = e.fora.map((f, i) => (f ? -1 : i)).filter((i) => i >= 0);
  if (resta.length <= 1) return acabar(e, resta.length ? resta[0] : -1, motivo);
  if (JOGOS[e.jogo].modelo === "vez") {
    e.lances.push({ s: alvo, m: { o: 1 } });
    if (e.vez === alvo) e.vez = seguinte(e, alvo);
  }
}

/** O outro aparelho parou de responder: o que ficou pode encerrar (só depois de SUMIU_MS sem sinal). */
export function sumiu(e, seat, vistos, agora, alvo) {
  if (!e.comecou || e.fim) return { erro: "Não há o que encerrar." };
  const quem = e.max === 2 ? 1 - seat : alvo;
  if (!casa(quem, e.max) || quem === seat || e.fora[quem]) return { erro: "Escolha quem sumiu." };
  if (agora - (vistos[quem] || 0) < SUMIU_MS) return { erro: "A outra pessoa ainda está aí. Espere um pouco." };
  if (e.max === 2) acabar(e, seat, "abandono");
  else tirar(e, quem, "abandono");
  return { ok: true };
}

export function desistir(e, seat) {
  if (!e.comecou || e.fim || e.fora[seat]) return { ok: true, nada: true };
  tirar(e, seat, "desistencia");
  return { ok: true };
}

export function sair(e, seat) {
  if (!e.comecou) {
    if (seat === 0) return { vazia: true };
    e.jogadores.splice(seat, 1);
    return { ok: true };
  }
  if (!e.fim) tirar(e, seat, "desistencia");
  e.saiu[seat] = true;
  return e.saiu.every(Boolean) ? { vazia: true } : { ok: true };
}

export function revanche(e, seat, semente) {
  if (!e.fim) return { erro: "A partida ainda não terminou." };
  if (e.saiu.some(Boolean)) return { erro: e.max === 2 ? "A outra pessoa saiu da mesa." : "Alguém saiu da mesa." };
  e.revanche[seat] = true;
  if (e.revanche.every(Boolean)) {
    e.lances = []; e.fim = null; e.relatos = {}; e.revanche = cheios(e.max, false);
    e.fora = cheios(e.max, false); e.prog = cheios(e.max, 0); e.rq = 0;
    e.rodada++; e.primeiro = (e.primeiro + 1) % e.max; e.semente = semente;
    e.vez = JOGOS[e.jogo].modelo === "alterna" ? e.primeiro : -1;
  }
  return { ok: true };
}

export function frase(e, seat, id) {
  if (!Number.isInteger(id) || id < 0 || id >= FRASES.length) return { erro: "Frase inválida." };
  const ultima = [...e.frases].reverse().find((f) => f.s === seat);
  if (ultima && e.fn - ultima.n < 1 && ultima.i === id) return { ok: true, nada: true };
  e.fn++;
  e.frases.push({ s: seat, i: id, n: e.fn });
  if (e.frases.length > 10) e.frases.shift();
  return { ok: true };
}

/** Mensagem escrita (já limpa por chat.js). Uma por 1,5 s por pessoa; guarda as 30 últimas. */
export function mensagem(e, seat, texto, agora) {
  if (!e.comecou && e.jogadores.length < 2) return { erro: "Espere alguém entrar para conversar." };
  if (typeof texto !== "string" || !texto) return { erro: "Mensagem vazia." };
  if (agora - (e.cl[seat] || 0) < CHAT_INTERVALO_MS) return { erro: "Calma, uma mensagem por vez." };
  e.cn++;
  e.chat.push({ s: seat, t: texto, n: e.cn });
  if (e.chat.length > 30) e.chat.shift();
  e.cl[seat] = agora;
  return { ok: true };
}

/**
 * O que cada aparelho vê. Os lances e a semente são públicos (os jogos de cartas e pedras saem da semente, que os dois
 * aparelhos conhecem); o usuário interno nunca sai daqui. `ocultos` = lugares cujo chat essa pessoa bloqueou.
 */
export function visao(e, seat, codigo, ocultos = []) {
  return {
    codigo, jogo: e.jogo, eu: seat, versao: e.versao, comecou: e.comecou, semente: e.semente, max: e.max, eq: e.eq,
    nomes: e.jogadores.map((j) => j.nome), primeiro: e.primeiro, vez: e.vez, lances: e.lances, fim: e.fim,
    placar: e.placar, rodada: e.rodada, revanche: e.revanche, frases: e.frases, saiu: e.saiu, fora: e.fora, prog: e.prog,
    chat: e.chat.filter((c) => !ocultos.includes(c.s)),
  };
}
