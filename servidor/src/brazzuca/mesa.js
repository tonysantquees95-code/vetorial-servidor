/**
 * Mesa online do Brazzuca (duas pessoas, cada uma no seu celular). Só regras, sem banco nem rede.
 *
 * Jogos de informação aberta e vez alternada: Velha, Damas e Xadrez. O servidor guarda a lista de
 * lances (`lances`) e confere de quem é a vez e a forma de cada lance; o Jogo da Velha ele confere inteiro
 * (casa livre, trinca, empate). Em Damas e Xadrez as regras das peças são conferidas pelos DOIS aparelhos,
 * que aplicam cada lance no próprio motor: lance que não cabe nas regras faz o outro aparelho avisar e
 * pedir o fim da partida. Quem ganhou nesses dois só vale quando os dois aparelhos dizem o mesmo
 * (`finalizar`), ou quando o outro some (`sumiu`).
 */
export const JOGOS = {
  velha: { nome: "Jogo da Velha" },
  damas: { nome: "Damas" },
  xadrez: { nome: "Xadrez" },
};
export const FRASES = [
  "Boa jogada!", "Calma que eu penso...", "Vamos de novo?", "Essa doeu!", "Que sorte!", "Bora!",
  "Valeu pela partida!", "Tá difícil, hein", "Cuidado aí", "Vai com calma", "Gostei!", "Já volto, um minuto",
];
export const SUMIU_MS = 90_000;
const LINHAS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const casa = (x, max) => Number.isInteger(x) && x >= 0 && x < max;

export function limparNome(n) {
  return String(n ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
}

export function novaMesa(jogo, usuario, nome, semente) {
  if (!JOGOS[jogo]) return { erro: "Esse jogo ainda não tem modo online." };
  return {
    estado: {
      jogo, jogadores: [{ u: usuario, nome: limparNome(nome) || "Jogador" }], comecou: false,
      primeiro: 0, vez: 0, lances: [], fim: null, relatos: {}, placar: [0, 0, 0], rodada: 1,
      revanche: [false, false], frases: [], fn: 0, semente, saiu: [false, false],
    },
  };
}

export const assento = (e, usuario) => e.jogadores.findIndex((j) => j.u === usuario);

export function entrar(e, usuario, nome) {
  const ja = assento(e, usuario);
  if (ja >= 0) return { ok: true, nada: true, assento: ja };
  if (e.jogadores.length >= 2) return { erro: "Essa mesa já está cheia." };
  let n = limparNome(nome) || "Jogador";
  if (n.toLowerCase() === e.jogadores[0].nome.toLowerCase()) n = n.slice(0, 14) + " 2";
  e.jogadores.push({ u: usuario, nome: n });
  e.comecou = true;
  return { ok: true, assento: 1 };
}

function tabuleiroDaVelha(e) {
  const b = Array(9).fill(null);
  for (const l of e.lances) b[l.m] = l.s;
  return b;
}

export function jogar(e, seat, n, m) {
  if (!e.comecou) return { erro: "Espere a outra pessoa entrar." };
  if (e.fim) return { erro: "A partida já terminou." };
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
  e.placar[v < 0 ? 2 : v]++;
}

/** Damas e Xadrez: cada aparelho diz quem ganhou (0, 1 ou -1 para empate). Vale quando os dois dizem o mesmo. */
export function finalizar(e, seat, v, agora) {
  if (!e.comecou || e.fim) return { ok: true, nada: true };
  if (e.jogo === "velha") return { ok: true, nada: true }; // o servidor já decide sozinho
  if (!(v === -1 || v === 0 || v === 1) || e.lances.length < 1) return { erro: "Resultado inválido." };
  e.relatos[seat] = { v, em: agora };
  const o = e.relatos[1 - seat];
  if (o) acabar(e, o.v === v ? v : -1, o.v === v ? "confirmado" : "divergencia");
  return { ok: true };
}

/** O outro aparelho parou de responder: o que ficou pode pedir a vitória (só depois de SUMIU_MS sem sinal). */
export function sumiu(e, seat, vistoDoOutro, agora) {
  if (!e.comecou || e.fim) return { erro: "Não há o que encerrar." };
  if (agora - vistoDoOutro < SUMIU_MS) return { erro: "A outra pessoa ainda está aí. Espere um pouco." };
  acabar(e, seat, "abandono");
  return { ok: true };
}

export function desistir(e, seat) {
  if (!e.comecou || e.fim) return { ok: true, nada: true };
  acabar(e, 1 - seat, "desistencia");
  return { ok: true };
}

export function sair(e, seat) {
  if (!e.comecou) return { vazia: true };
  if (!e.fim) acabar(e, 1 - seat, "desistencia");
  e.saiu[seat] = true;
  return e.saiu[0] && e.saiu[1] ? { vazia: true } : { ok: true };
}

export function revanche(e, seat, semente) {
  if (!e.fim) return { erro: "A partida ainda não terminou." };
  if (e.saiu[1 - seat]) return { erro: "A outra pessoa saiu da mesa." };
  e.revanche[seat] = true;
  if (e.revanche[0] && e.revanche[1]) {
    e.lances = []; e.fim = null; e.relatos = {}; e.revanche = [false, false];
    e.rodada++; e.primeiro = 1 - e.primeiro; e.vez = e.primeiro; e.semente = semente;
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

/** O que cada aparelho vê. Tudo é público (jogos de informação aberta); o usuário interno nunca sai daqui. */
export function visao(e, seat, codigo) {
  return {
    codigo, jogo: e.jogo, eu: seat, versao: e.versao, comecou: e.comecou, semente: e.semente,
    nomes: e.jogadores.map((j) => j.nome), primeiro: e.primeiro, vez: e.vez, lances: e.lances, fim: e.fim,
    placar: e.placar, rodada: e.rodada, revanche: e.revanche, frases: e.frases, saiu: e.saiu,
  };
}
