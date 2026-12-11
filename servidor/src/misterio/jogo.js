// Mistério no Boteco (Brazzuca): as regras do jogo, sem banco nem rede, para testar e para o servidor só aplicar.
// Quem sumiu com a féria? Cada pessoa joga no seu celular; o servidor guarda a sala e confere cada jogada.
// Cartas: 0-5 suspeitos, 6-11 objetos, 12-20 salas. Três delas ficam no envelope (a solução).

export const SUSPEITOS = ["Seu Zé", "Dona Neide", "Tião", "Marilu", "Bira", "Zeca"];
export const OBJETOS = ["Pé de cabra", "Chave falsa", "Taco de sinuca", "Corda do varal", "Chave inglesa", "Garrafa de cachaça"];
export const SALAS = ["Balcão", "Cozinha", "Salão", "Mesa de sinuca", "Palco", "Banheiro", "Adega", "Calçada", "Escritório"];
export const TOTAL_CARTAS = SUSPEITOS.length + OBJETOS.length + SALAS.length; // 21
export const MIN_JOGADORES = 3;
export const MAX_JOGADORES = 6;
const MAX_LOG = 80;

export const carta = { suspeito: (i) => i, objeto: (i) => SUSPEITOS.length + i, sala: (i) => SUSPEITOS.length + OBJETOS.length + i };
export function nomeDaCarta(c) {
  if (c < 6) return SUSPEITOS[c];
  if (c < 12) return OBJETOS[c - 6];
  return SALAS[c - 12];
}

const inteiro = (v, max) => Number.isInteger(v) && v >= 0 && v < max;
export function limparNome(v) {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f<>&"'`\u2028\u2029]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
}

export function novaSala(codigo, nomeAnfitriao, token, agora = Date.now()) {
  const nome = limparNome(nomeAnfitriao);
  if (!nome) return { erro: "Digite seu nome (até 16 letras)." };
  return {
    estado: {
      codigo, versao: 1, fase: "sala", criado: agora, seq: 0,
      jogadores: [{ nome, token, peca: 0, mao: [], fora: false }],
      pecas: Array(SUSPEITOS.length).fill(null),
      envelope: [], vez: 0, moveu: false, palpitou: false, vencedor: null, log: [],
    },
  };
}

function registrar(e, texto, extra = {}) {
  e.seq += 1;
  e.log.push({ n: e.seq, t: texto, ...extra });
  if (e.log.length > MAX_LOG) e.log.splice(0, e.log.length - MAX_LOG);
}

export function entrar(e, nome, token) {
  if (e.fase !== "sala") return { erro: "A partida já começou." };
  if (e.jogadores.length >= MAX_JOGADORES) return { erro: "A mesa está cheia (6 pessoas)." };
  let n = limparNome(nome);
  if (!n) return { erro: "Digite seu nome (até 16 letras)." };
  const usados = new Set(e.jogadores.map((j) => j.nome.toLowerCase()));
  if (usados.has(n.toLowerCase())) { let k = 2; while (usados.has(`${n.slice(0, 13)} ${k}`.toLowerCase())) k++; n = `${n.slice(0, 13)} ${k}`; }
  const usadas = new Set(e.jogadores.map((j) => j.peca));
  let peca = 0; while (usadas.has(peca)) peca++;
  e.jogadores.push({ nome: n, token, peca, mao: [], fora: false });
  registrar(e, `${n} sentou à mesa.`);
  return { ok: true, indice: e.jogadores.length - 1 };
}

export function embaralhar(lista, rnd = Math.random) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function iniciar(e, quem, rnd = Math.random) {
  if (e.fase !== "sala") return { erro: "A partida já começou." };
  if (quem !== 0) return { erro: "Só quem criou a sala pode começar." };
  if (e.jogadores.length < MIN_JOGADORES) return { erro: `Precisa de pelo menos ${MIN_JOGADORES} pessoas.` };
  const s = Math.floor(rnd() * SUSPEITOS.length), o = Math.floor(rnd() * OBJETOS.length), r = Math.floor(rnd() * SALAS.length);
  e.envelope = [carta.suspeito(s), carta.objeto(o), carta.sala(r)];
  const restantes = embaralhar(Array.from({ length: TOTAL_CARTAS }, (_, i) => i).filter((c) => !e.envelope.includes(c)), rnd);
  e.jogadores.forEach((j) => { j.mao = []; j.fora = false; });
  restantes.forEach((c, i) => e.jogadores[i % e.jogadores.length].mao.push(c));
  e.jogadores.forEach((j) => j.mao.sort((a, b) => a - b));
  e.pecas = Array(SUSPEITOS.length).fill(null);
  e.fase = "jogo"; e.vez = Math.floor(rnd() * e.jogadores.length); e.moveu = false; e.palpitou = false; e.vencedor = null;
  registrar(e, "A féria sumiu do cofre do boteco! Descubram quem pegou, com o quê e onde. Cada um já recebeu as suas cartas.");
  registrar(e, `Começa ${e.jogadores[e.vez].nome}.`);
  return { ok: true };
}

const vivos = (e) => e.jogadores.filter((j) => !j.fora).length;
function proximaVez(e) {
  const n = e.jogadores.length;
  for (let k = 1; k <= n; k++) {
    const i = (e.vez + k) % n;
    if (!e.jogadores[i].fora) { e.vez = i; break; }
  }
  e.moveu = false; e.palpitou = false;
  registrar(e, `Vez de ${e.jogadores[e.vez].nome}.`);
}

function daVez(e, quem) {
  if (e.fase !== "jogo") return "A partida não está em andamento.";
  if (e.vez !== quem) return "Não é a sua vez.";
  return null;
}

export function mover(e, quem, sala) {
  const erro = daVez(e, quem); if (erro) return { erro };
  if (!inteiro(sala, SALAS.length)) return { erro: "Sala inválida." };
  if (e.moveu) return { erro: "Você já se moveu nesta vez." };
  if (e.palpitou) return { erro: "Depois do palpite não dá mais para andar." };
  const j = e.jogadores[quem];
  e.pecas[j.peca] = sala; e.moveu = true;
  registrar(e, `${j.nome} (${SUSPEITOS[j.peca]}) foi para ${SALAS[sala]}.`);
  return { ok: true };
}

export function palpitar(e, quem, suspeito, objeto, rnd = Math.random) {
  const erro = daVez(e, quem); if (erro) return { erro };
  if (!inteiro(suspeito, SUSPEITOS.length) || !inteiro(objeto, OBJETOS.length)) return { erro: "Escolha um suspeito e um objeto." };
  if (e.palpitou) return { erro: "Um palpite por vez." };
  const j = e.jogadores[quem], sala = e.pecas[j.peca];
  if (sala === null || sala === undefined) return { erro: "Entre em uma sala antes de dar o palpite." };
  e.pecas[suspeito] = sala; e.palpitou = true;
  registrar(e, `${j.nome} palpitou: ${SUSPEITOS[suspeito]}, com ${OBJETOS[objeto]}, em ${SALAS[sala]}.`);
  const pedidas = [carta.suspeito(suspeito), carta.objeto(objeto), carta.sala(sala)];
  const n = e.jogadores.length;
  const nao = [];
  const anotar = (mostrou) => {
    // Quem estava de olho (os computadores do modo solo) guarda o que viu: quem perguntou, as três cartas, quem mostrou e quem não tinha.
    if (!e.solo) return;
    e.obs = e.obs || [];
    e.obs.push({ q: quem, trio: pedidas, mostrou, nao });
    if (e.obs.length > 60) e.obs.splice(0, e.obs.length - 60);
  };
  for (let k = 1; k < n; k++) {
    const i = (quem + k) % n, outro = e.jogadores[i];
    const tem = outro.mao.filter((c) => pedidas.includes(c));
    if (tem.length) {
      const c = tem[Math.floor(rnd() * tem.length)];
      registrar(e, `${outro.nome} mostrou uma carta para ${j.nome}.`);
      registrar(e, `${outro.nome} mostrou a você: ${nomeDaCarta(c)}.`, { para: quem, carta: c });
      if (j.bot && (j.nivel !== "facil" || rnd() < 0.6)) (j.vistas = j.vistas || []).push({ c, de: i });
      anotar(i);
      return { ok: true, mostrou: i, carta: c };
    }
    nao.push(i);
    registrar(e, `${outro.nome} não tinha nenhuma das três.`);
  }
  registrar(e, "Ninguém tinha nenhuma das três cartas!");
  anotar(null);
  return { ok: true, mostrou: null };
}

export function acusar(e, quem, suspeito, objeto, sala) {
  const erro = daVez(e, quem); if (erro) return { erro };
  if (!inteiro(suspeito, SUSPEITOS.length) || !inteiro(objeto, OBJETOS.length) || !inteiro(sala, SALAS.length)) return { erro: "Escolha suspeito, objeto e sala." };
  const j = e.jogadores[quem];
  registrar(e, `${j.nome} ACUSOU: ${SUSPEITOS[suspeito]}, com ${OBJETOS[objeto]}, em ${SALAS[sala]}!`);
  const certo = e.envelope[0] === carta.suspeito(suspeito) && e.envelope[1] === carta.objeto(objeto) && e.envelope[2] === carta.sala(sala);
  if (certo) {
    e.fase = "fim"; e.vencedor = quem; e.resolvido = true;
    registrar(e, `Acertou! ${j.nome} resolveu o mistério.`);
    return { ok: true, certo: true };
  }
  j.fora = true;
  registrar(e, `Errou! ${j.nome} está fora da investigação, mas continua mostrando cartas.`);
  if (vivos(e) === 1) {
    const i = e.jogadores.findIndex((x) => !x.fora);
    e.fase = "fim"; e.vencedor = i;
    registrar(e, `Só sobrou ${e.jogadores[i].nome}: ganhou por ficar na mesa.`);
  } else proximaVez(e);
  return { ok: true, certo: false };
}

// ---------------------------------------------------------------- modo solo: o computador joga
// Os três adversários do Brazzuca. O nível muda o quanto cada um lembra e deduz; nenhum enxerga o envelope nem a mão dos outros.
export const ADVERSARIOS = { facil: "Seu Zé", medio: "Dona Rosa", dificil: "Seu Joaquim" };
const INI = [0, SUSPEITOS.length, SUSPEITOS.length + OBJETOS.length];
const QTD = [SUSPEITOS.length, OBJETOS.length, SALAS.length];

// carta -> quem tem (índice), só do que o bot realmente sabe
function saber(e, bi) {
  const b = e.jogadores[bi];
  const dono = new Map();
  b.mao.forEach((c) => dono.set(c, bi));
  (b.vistas || []).forEach((v) => { if (!dono.has(v.c)) dono.set(v.c, v.de); });
  if (b.nivel === "dificil") {
    const obs = e.obs || [];
    const nao = e.jogadores.map(() => new Set());
    obs.forEach((o) => o.nao.forEach((p) => o.trio.forEach((c) => nao[p].add(c))));
    for (let mudou = true, g = 0; mudou && g < 12; g++) {
      mudou = false;
      for (const o of obs) {
        if (o.mostrou === null || o.q === bi) continue;
        const p = o.mostrou;
        if (o.trio.some((c) => dono.get(c) === p)) continue;
        const cand = o.trio.filter((c) => !dono.has(c) && !nao[p].has(c));
        if (cand.length === 1) { dono.set(cand[0], p); mudou = true; }
      }
    }
  }
  return dono;
}
const incognitas = (dono, t) => Array.from({ length: QTD[t] }, (_, i) => INI[t] + i).filter((c) => !dono.has(c));

function turnoDoBot(e, rnd) {
  const bi = e.vez, b = e.jogadores[bi];
  const sorteia = (l) => l[Math.floor(rnd() * l.length)];
  const listas = () => { const d = saber(e, bi); return [incognitas(d, 0), incognitas(d, 1), incognitas(d, 2)]; };
  const acusa = (l) => acusar(e, bi, sorteia(l[0]) - INI[0], sorteia(l[1]) - INI[1], sorteia(l[2]) - INI[2]);
  let l = listas();
  const certo = (x) => x.every((q) => q.length === 1);
  const chute = (x) => b.nivel === "facil" && x[0].length * x[1].length * x[2].length <= 2 && rnd() < 0.5;
  if (certo(l) || chute(l)) { acusa(l); return; }
  // andar: quem pensa vai a uma sala ainda sem dono; o distraído vai a qualquer uma
  const atual = e.pecas[b.peca];
  let alvo;
  if (b.nivel === "facil") alvo = Math.floor(rnd() * SALAS.length);
  else {
    const livres = l[2].map((c) => c - INI[2]);
    alvo = atual !== null && atual !== undefined && livres.includes(atual) && rnd() < 0.5 ? atual : sorteia(livres);
  }
  if (!e.moveu && (atual === null || atual === undefined || alvo !== atual)) mover(e, bi, alvo);
  // palpite: o distraído às vezes pergunta por carta que já viu
  const qualquer = (t) => INI[t] + Math.floor(rnd() * QTD[t]);
  const susp = b.nivel === "facil" && rnd() < 0.4 ? qualquer(0) : sorteia(l[0]);
  const obj = b.nivel === "facil" && rnd() < 0.4 ? qualquer(1) : sorteia(l[1]);
  palpitar(e, bi, susp - INI[0], obj - INI[1], rnd);
  l = listas();
  if (certo(l)) { acusa(l); return; }
  passar(e, bi);
}

export function jogarBots(e, rnd = Math.random) {
  if (!e.solo) return;
  for (let k = 0; k < 150 && e.fase === "jogo"; k++) {
    if (e.jogadores[0].fora) {
      e.fase = "fim"; e.vencedor = null; e.resolvido = false;
      registrar(e, "Você saiu da investigação. O mistério ficou sem solução.");
      return;
    }
    if (!e.jogadores[e.vez].bot) return;
    turnoDoBot(e, rnd);
  }
}

// Sala de um jogador só: ele e 2 ou 3 adversários do computador, já começando.
export function novaSalaSolo(codigo, nome, token, niveis, rnd = Math.random, agora = Date.now()) {
  const lista = Array.isArray(niveis) ? [...new Set(niveis)].filter((n) => ADVERSARIOS[n]) : [];
  if (lista.length < 2 || lista.length > 3) return { erro: "Escolha 2 ou 3 adversários." };
  const r = novaSala(codigo, nome, token, agora);
  if (r.erro) return r;
  const e = r.estado;
  e.solo = true;
  lista.forEach((n, i) => {
    let nm = ADVERSARIOS[n];
    if (e.jogadores[0].nome.toLowerCase() === nm.toLowerCase()) e.jogadores[0].nome = `${e.jogadores[0].nome.slice(0, 13)} 2`;
    e.jogadores.push({ nome: nm, token: null, peca: i + 1, mao: [], fora: false, bot: true, nivel: n, vistas: [] });
  });
  iniciar(e, 0, rnd);
  jogarBots(e, rnd);
  return { estado: e };
}

export function passar(e, quem) {
  const erro = daVez(e, quem); if (erro) return { erro };
  proximaVez(e);
  return { ok: true };
}

export function sair(e, quem) {
  if (e.fase === "sala") {
    const [j] = e.jogadores.splice(quem, 1);
    registrar(e, `${j.nome} saiu da mesa.`);
    return { ok: true, vazia: e.jogadores.length === 0 };
  }
  const j = e.jogadores[quem];
  if (e.solo) { e.fase = "fim"; e.vencedor = null; return { ok: true, vazia: true }; }
  if (!j || j.fora) return { ok: true };
  j.fora = true; j.saiu = true;
  registrar(e, `${j.nome} saiu da partida.`);
  if (e.fase === "jogo") {
    if (vivos(e) <= 1) {
      const i = e.jogadores.findIndex((x) => !x.fora);
      e.fase = "fim"; e.vencedor = i >= 0 ? i : null;
      if (i >= 0) registrar(e, `Só sobrou ${e.jogadores[i].nome}: ganhou por ficar na mesa.`);
    } else if (e.vez === quem) proximaVez(e);
  }
  return { ok: true };
}

// O que cada pessoa pode ver: só as próprias cartas e os avisos feitos para ela. A solução só aparece no fim.
export function visao(e, quem) {
  const eu = e.jogadores[quem];
  return {
    codigo: e.codigo, versao: e.versao, fase: e.fase, eu: quem, anfitriao: 0, solo: !!e.solo,
    jogadores: e.jogadores.map((j, i) => ({ i, nome: j.nome, peca: j.peca, fora: j.fora, saiu: !!j.saiu, cartas: j.mao.length, sala: e.pecas[j.peca], bot: !!j.bot })),
    pecas: e.pecas.slice(), vez: e.vez, moveu: e.moveu, palpitou: e.palpitou,
    minhaMao: eu.mao.slice(),
    log: e.log.filter((l) => l.para === undefined || l.para === quem).map((l) => ({ n: l.n, t: l.t, ...(l.para === quem ? { carta: l.carta } : {}) })),
    vencedor: e.vencedor, resolvido: !!e.resolvido,
    solucao: e.fase === "fim" ? e.envelope.slice() : null,
  };
}
