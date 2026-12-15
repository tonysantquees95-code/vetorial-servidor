// Registro auditável das ações da Mayvis no Vetorial One (issue #6 do vetorial-one).
//
// O servidor NÃO executa nada aqui: o app executa só ações do catálogo dele
// (fail-closed) e manda uma linha por tentativa — feita, recusada, cancelada
// ou com erro. O registro é da própria conta: ninguém lê o de outra pessoa.
// Revogar um aparelho (DELETE /id/dispositivos/<id>) encerra a sessão dele, e
// a partir daí nenhuma ação nova é registrada nem executada por ele.

export class ErroAcoes extends Error {
  constructor(status, codigo, mensagem) {
    super(mensagem);
    this.name = "ErroAcoes";
    this.status = status;
    this.codigo = codigo;
  }
}

export const SUPERFICIES = new Set(["navegacao", "aparencia", "ajuda", "aplicativo", "forge", "orbit", "agente"]);
export const RISCOS = new Set(["leitura", "baixo", "sensivel"]);
export const ORIGENS = new Set(["one", "marvin"]);
export const RESULTADOS = new Set(["feito", "recusado", "cancelado", "erro"]);
const ACAO = /^[a-z0-9][a-z0-9._-]{1,59}$/;
// Alvo é só um identificador curto (ex.: "dono/repo", "forge", "tema-gelo").
const ALVO = /^[A-Za-z0-9._/:-]{0,120}$/;
export const LIMITE_DIA = 3000;
export const GUARDAR_POR_CONTA = 500;

export function validarRegistro(d) {
  if (!d || typeof d !== "object") throw new ErroAcoes(400, "registro_invalido", "Registro inválido.");
  const acao = String(d.acao || "");
  const superficie = String(d.superficie || "");
  const risco = String(d.risco || "");
  const origem = String(d.origem || "one");
  const resultado = String(d.resultado || "");
  const alvo = String(d.alvo ?? "");
  if (!ACAO.test(acao)) throw new ErroAcoes(400, "acao_invalida", "Nome de ação inválido.");
  if (!SUPERFICIES.has(superficie)) throw new ErroAcoes(400, "superficie_invalida", "Superfície desconhecida.");
  if (!RISCOS.has(risco)) throw new ErroAcoes(400, "risco_invalido", "Nível de risco desconhecido.");
  if (!ORIGENS.has(origem)) throw new ErroAcoes(400, "origem_invalida", "Origem desconhecida.");
  if (!RESULTADOS.has(resultado)) throw new ErroAcoes(400, "resultado_invalido", "Resultado desconhecido.");
  if (!ALVO.test(alvo)) throw new ErroAcoes(400, "alvo_invalido", "Alvo inválido.");
  // Ação sensível só conta como feita se a pessoa confirmou.
  const confirmado = d.confirmado === true;
  if (risco === "sensivel" && resultado === "feito" && !confirmado) {
    throw new ErroAcoes(400, "sem_confirmacao", "Ação sensível feita sem confirmação não é aceita.");
  }
  return { acao, superficie, risco, origem, resultado, alvo, confirmado };
}

export async function registrarAcao(env, ctx, dados, agora = Date.now()) {
  const r = validarRegistro(dados);
  const usuario = ctx.usuario.id;
  // Limite por dia num único INSERT condicionado (sem "consulta e depois grava").
  const res = await env.DB.prepare(
    `INSERT INTO one_acoes (usuario, dispositivo, acao, superficie, risco, origem, resultado, confirmado, alvo, criado)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM one_acoes WHERE usuario = ? AND criado > ?) < ?`,
  ).bind(usuario, String(ctx.dispositivo || ""), r.acao, r.superficie, r.risco, r.origem, r.resultado,
    r.confirmado ? 1 : 0, r.alvo, agora, usuario, agora - 86_400_000, LIMITE_DIA).run();
  if (!res.meta?.changes) throw new ErroAcoes(429, "limite_registro", "Limite de registros do dia atingido.");
  // Guarda só os mais recentes de cada conta.
  await env.DB.prepare(
    `DELETE FROM one_acoes WHERE usuario = ? AND id NOT IN
       (SELECT id FROM one_acoes WHERE usuario = ? ORDER BY id DESC LIMIT ?)`,
  ).bind(usuario, usuario, GUARDAR_POR_CONTA).run();
  return { ok: true, id: res.meta.last_row_id ?? null, criado: agora };
}

export async function listarAcoes(env, ctx, limite = 50) {
  const n = Math.max(1, Math.min(200, Number(limite) || 50));
  const { results } = await env.DB.prepare(
    `SELECT id, acao, superficie, risco, origem, resultado, confirmado, alvo, criado,
            CASE WHEN dispositivo = ? THEN 1 ELSE 0 END AS esteAparelho
       FROM one_acoes WHERE usuario = ? ORDER BY id DESC LIMIT ?`,
  ).bind(String(ctx.dispositivo || ""), ctx.usuario.id, n).all();
  return {
    acoes: (results || []).map((a) => ({
      ...a, confirmado: a.confirmado === 1, esteAparelho: a.esteAparelho === 1,
    })),
  };
}

/** Rotas /id/one/acoes — chamar com a sessão do Vetorial ID já validada. */
export async function tratarAcoes(env, { caminho, url, metodo, ctx, lerCorpo }) {
  if (caminho !== "/id/one/acoes") return null;
  if (metodo === "GET") return listarAcoes(env, ctx, url.searchParams.get("limite"));
  if (metodo === "POST") return registrarAcao(env, ctx, await lerCorpo());
  throw new ErroAcoes(405, "metodo_nao_permitido", "Método não permitido.");
}
