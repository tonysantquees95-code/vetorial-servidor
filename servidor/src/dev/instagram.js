// Instagram da Vetorial Tech: o Claude prepara o pacote da semana, o administrador aprova no Painel Dev e o
// servidor publica pela API oficial (Instagram com login do Instagram, graph.instagram.com) e lê os números.
// Regras: nada sai sem aprovação; o token fica cifrado e nunca volta para a tela; se não der para saber se o post
// saiu, ele vai para "conferir" (nunca publica de novo sozinho).
import { cifrar, decifrar } from "../loja/cripto.js";
import { ErroLoja } from "../loja/lojas.js";
import { comPrazo } from "../prazo.js";

const API = "https://graph.instagram.com";
const GRAPH = `${API}/v23.0`;
const FACEBOOK = "https://graph.facebook.com/v23.0";
const NOSSA_CONTA = "vetorial_tech"; // pelo Facebook um token enxerga várias contas (a da loja também): só esta serve
const base = (token) => (token.startsWith("EAA") ? FACEBOOK : GRAPH);
export const TIPOS = ["foto", "reels", "story"];
const DIA = 86_400_000;
const MAX_TENTATIVAS = 3;

async function pedir(f, url, { token, corpo } = {}) {
  const r = await comPrazo(url, {
    method: corpo ? "POST" : "GET",
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(corpo ? { "content-type": "application/json" } : {}) },
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  }, 30000, f);
  let d = {};
  try { d = await r.json(); } catch { /* resposta sem JSON */ }
  if (!r.ok) {
    const e = new Error(String((d.error && d.error.message) || `HTTP ${r.status}`).slice(0, 300));
    e.recusado = r.status >= 400 && r.status < 500;
    throw e;
  }
  return d;
}

async function conta(env) {
  const l = await env.DB.prepare("SELECT * FROM vt_instagram_conta WHERE id = 1").first();
  return l ? { ...l, ...(await decifrar(env, l.dados)) } : null;
}

/** Login pelo Facebook (o mesmo caminho da loja na Valenial AI): acha a página ligada à @vetorial_tech. */
async function pelaPagina(f, token) {
  let paginas;
  try { paginas = (await pedir(f, `${FACEBOOK}/me/accounts?fields=access_token,instagram_business_account{id,username}&limit=100`, { token })).data || []; }
  catch { throw new ErroLoja(400, "token_recusado", "A Meta não aceitou esse token. Gere outro e estenda antes de colar."); }
  const p = paginas.find((x) => String(x.instagram_business_account?.username || "").toLowerCase() === NOSSA_CONTA);
  if (!p?.access_token) throw new ErroLoja(400, "conta_nao_lida", `Esse token não dá acesso à @${NOSSA_CONTA}. Ligue a conta a uma página do Facebook e marque a página ao gerar o token.`);
  return { token: p.access_token, igUserId: String(p.instagram_business_account.id), usuario: NOSSA_CONTA };
}

async function peloInstagram(f, token) {
  let eu;
  try { eu = await pedir(f, `${GRAPH}/me?fields=user_id,username`, { token }); }
  catch { throw new ErroLoja(400, "token_recusado", "O Instagram não aceitou esse token. Gere outro no painel da Meta."); }
  if (String(eu.username || "").toLowerCase() !== NOSSA_CONTA) throw new ErroLoja(400, "outra_conta", `Esse token é de outra conta. Use o da @${NOSSA_CONTA}.`);
  return { token, igUserId: String(eu.user_id || eu.id || ""), usuario: NOSSA_CONTA };
}

export async function conectar(env, { token }, { agora = Date.now(), f = fetch } = {}) {
  const colado = String(token || "").replace(/\s+/g, "");
  if (!/^(IG|EAA)[A-Za-z0-9_-]{30,600}$/.test(colado)) throw new ErroLoja(400, "token_invalido", "Cole o token do Instagram (começa com IG) ou o do Facebook (começa com EAA).");
  const eu = colado.startsWith("EAA") ? await pelaPagina(f, colado) : await peloInstagram(f, colado);
  const { token: t, igUserId } = eu;
  if (!/^\d{5,25}$/.test(igUserId)) throw new ErroLoja(400, "conta_nao_lida", "A Meta não devolveu a conta.");
  await env.DB.prepare("INSERT INTO vt_instagram_conta (id, dados, arroba, renovado, atualizado) VALUES (1, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET dados = excluded.dados, arroba = excluded.arroba, renovado = excluded.renovado, atualizado = excluded.atualizado")
    .bind(await cifrar(env, { token: t, igUserId }), eu.usuario, agora, agora).run();
  return { conectado: true, usuario: eu.usuario };
}

export async function desconectar(env) {
  await env.DB.prepare("DELETE FROM vt_instagram_conta").run();
  return { conectado: false };
}

const paraTela = (p) => ({ id: p.id, tipo: p.tipo, midia: p.midia, legenda: p.legenda, quando: p.quando, status: p.status, link: p.link, erro: p.erro, metricas: JSON.parse(p.metricas || "{}"), metricasEm: p.metricas_em, publicadoEm: p.publicado_em });

export async function resumo(env) {
  const c = await env.DB.prepare("SELECT arroba, renovado FROM vt_instagram_conta WHERE id = 1").first();
  const { results } = await env.DB.prepare("SELECT * FROM vt_instagram_posts WHERE status <> 'cancelado' ORDER BY COALESCE(publicado_em, quando, criado) DESC LIMIT 100").all();
  return { conectado: !!c, usuario: c?.arroba || "", renovado: c?.renovado || 0, posts: results.map(paraTela) };
}

function conferirPost(d) {
  const tipo = String(d.tipo || "");
  if (!TIPOS.includes(tipo)) throw new ErroLoja(400, "tipo_invalido", "Use foto, reels ou story.");
  let u;
  try { u = new URL(String(d.midia || "")); } catch { u = null; }
  if (!u || u.protocol !== "https:" || u.username || u.password) throw new ErroLoja(400, "midia_invalida", "A mídia precisa ser um endereço https público.");
  if (tipo === "reels" && !/\.(mp4|mov)$/i.test(u.pathname)) throw new ErroLoja(400, "midia_invalida", "Reels precisa de um vídeo MP4 ou MOV.");
  if (tipo === "foto" && !/\.jpe?g$/i.test(u.pathname)) throw new ErroLoja(400, "midia_invalida", "Foto precisa ser JPEG.");
  const legenda = String(d.legenda || "").slice(0, 2200);
  const quando = d.quando == null || d.quando === "" ? null : typeof d.quando === "number" ? d.quando : Date.parse(d.quando);
  if (quando !== null && !Number.isFinite(quando)) throw new ErroLoja(400, "data_invalida", "Data inválida.");
  return { tipo, midia: u.href, legenda, quando };
}

/** Cria rascunhos (um ou um pacote). `ref` repetido é ignorado. */
export async function importar(env, { posts }, { agora = Date.now() } = {}) {
  if (!Array.isArray(posts) || !posts.length || posts.length > 30) throw new ErroLoja(400, "pacote_invalido", "O pacote precisa ter de 1 a 30 posts.");
  const limpos = posts.map((p) => ({ ...conferirPost(p || {}), ref: String(p?.ref || "").slice(0, 80) }));
  let novos = 0;
  for (const p of limpos) {
    const r = await env.DB.prepare("INSERT OR IGNORE INTO vt_instagram_posts (ref, tipo, midia, legenda, quando, criado, atualizado) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(p.ref, p.tipo, p.midia, p.legenda, p.quando, agora, agora).run();
    novos += r.meta.changes;
  }
  return { novos, repetidos: limpos.length - novos };
}

/** Ações do administrador sobre um post. */
export async function agir(env, id, d, { agora = Date.now() } = {}) {
  const p = await env.DB.prepare("SELECT * FROM vt_instagram_posts WHERE id = ?").bind(Number(id)).first();
  if (!p) throw new ErroLoja(404, "post_inexistente", "Post não encontrado.");
  const gravar = (sql, ...v) => env.DB.prepare(`UPDATE vt_instagram_posts SET ${sql}, atualizado = ? WHERE id = ? AND status = ?`).bind(...v, agora, p.id, p.status).run();
  const parado = ["rascunho", "aprovado", "erro", "conferir"].includes(p.status);
  if (!parado) throw new ErroLoja(409, "post_em_andamento", "Esse post já está sendo publicado ou já saiu.");
  if (d.acao === "editar") {
    const n = conferirPost({ tipo: p.tipo, midia: p.midia, legenda: d.legenda ?? p.legenda, quando: d.quando !== undefined ? d.quando : p.quando });
    await gravar("legenda = ?, quando = ?, status = 'rascunho', conteiner = ''", n.legenda, n.quando); // mudou, aprova de novo
  } else if (d.acao === "aprovar") {
    await gravar("status = 'aprovado', quando = ?, erro = '', tentativas = 0, conteiner = ''", Math.max(p.quando ?? agora, agora));
  } else if (d.acao === "cancelar") {
    await gravar("status = 'cancelado'");
  } else throw new ErroLoja(400, "acao_invalida", "Use aprovar, editar ou cancelar.");
  return paraTela(await env.DB.prepare("SELECT * FROM vt_instagram_posts WHERE id = ?").bind(p.id).first());
}

async function mudar(env, id, de, para, campos, agora) {
  const nomes = Object.keys(campos);
  const r = await env.DB.prepare(`UPDATE vt_instagram_posts SET status = ?${nomes.map((n) => `, ${n} = ?`).join("")}, atualizado = ? WHERE id = ? AND status = ?`)
    .bind(para, ...nomes.map((n) => campos[n]), agora, id, de).run();
  return r.meta.changes === 1;
}

async function falhou(env, p, de, e, agora) {
  const t = p.tentativas + 1;
  const fim = t >= MAX_TENTATIVAS;
  await mudar(env, p.id, de, fim ? "erro" : "aprovado", { tentativas: t, erro: String(e.message).slice(0, 300), conteiner: "", quando: fim ? p.quando : agora + t * 10 * 60_000 }, agora);
}

/** 1º passo: manda a mídia para o Instagram (cria o "contêiner"). Nada fica visível ainda. */
async function enviar(env, c, p, f, agora) {
  if (!(await mudar(env, p.id, "aprovado", "enviando", {}, agora))) return;
  try {
    const corpo = p.tipo === "reels" ? { media_type: "REELS", video_url: p.midia, caption: p.legenda, share_to_feed: true }
      : p.tipo === "story" ? { media_type: "STORIES", ...(/\.(mp4|mov)$/i.test(new URL(p.midia).pathname) ? { video_url: p.midia } : { image_url: p.midia }) }
      : { image_url: p.midia, caption: p.legenda };
    const r = await pedir(f, `${base(c.token)}/${c.igUserId}/media`, { token: c.token, corpo });
    if (!r.id) throw new Error("O Instagram não aceitou a mídia.");
    await mudar(env, p.id, "enviando", "processando", { conteiner: String(r.id) }, agora);
  } catch (e) { await falhou(env, p, "enviando", e, agora); }
}

/** 2º passo: quando o Instagram termina de processar, publica. */
async function concluir(env, c, p, f, agora) {
  let estado;
  try { estado = (await pedir(f, `${base(c.token)}/${encodeURIComponent(p.conteiner)}?fields=status_code`, { token: c.token })).status_code; }
  catch { return; } // tenta no próximo ciclo
  if (estado === "ERROR" || estado === "EXPIRED") return falhou(env, p, "processando", new Error("O Instagram não conseguiu processar a mídia."), agora);
  if (estado === "PUBLISHED") return mudar(env, p.id, "processando", "conferir", { erro: "O Instagram diz que já foi publicado. Confira no perfil." }, agora);
  if (estado !== "FINISHED") return;
  if (!(await mudar(env, p.id, "processando", "publicando", {}, agora))) return;
  let id;
  try {
    id = (await pedir(f, `${base(c.token)}/${c.igUserId}/media_publish`, { token: c.token, corpo: { creation_id: p.conteiner } })).id;
    if (!id) throw new Error("sem confirmação");
  } catch (e) {
    if (e.recusado) return falhou(env, p, "publicando", e, agora);
    return mudar(env, p.id, "publicando", "conferir", { erro: "O Instagram não confirmou. Confira no perfil antes de aprovar de novo." }, agora);
  }
  let link = "";
  try { link = (await pedir(f, `${base(c.token)}/${id}?fields=permalink`, { token: c.token })).permalink || ""; } catch { /* sem link, o post saiu igual */ }
  await mudar(env, p.id, "publicando", "publicado", { ig_id: String(id), link, erro: "", publicado_em: agora }, agora);
}

/** Curtidas e comentários sempre; alcance, salvos etc. quando o token tem a permissão de métricas. */
export async function lerMetricas(env, c, f, agora, { forcar = false } = {}) {
  const { results } = await env.DB.prepare("SELECT * FROM vt_instagram_posts WHERE status = 'publicado' AND tipo <> 'story' AND publicado_em > ? AND metricas_em < ? ORDER BY metricas_em LIMIT 5")
    .bind(agora - 30 * DIA, forcar ? agora : agora - 6 * 3_600_000).all();
  for (const p of results) {
    const m = {};
    try {
      const b = await pedir(f, `${base(c.token)}/${p.ig_id}?fields=like_count,comments_count`, { token: c.token });
      Object.assign(m, { curtidas: b.like_count ?? 0, comentarios: b.comments_count ?? 0 });
    } catch { /* tenta depois */ }
    try {
      const i = await pedir(f, `${base(c.token)}/${p.ig_id}/insights?metric=reach,saved,shares,views`, { token: c.token });
      const nomes = { reach: "alcance", saved: "salvos", shares: "envios", views: "visualizacoes" };
      for (const x of i.data || []) if (nomes[x.name]) m[nomes[x.name]] = x.values?.[0]?.value ?? 0;
    } catch { /* sem a permissão de métricas */ }
    await env.DB.prepare("UPDATE vt_instagram_posts SET metricas = ?, metricas_em = ? WHERE id = ?").bind(JSON.stringify(Object.keys(m).length ? m : JSON.parse(p.metricas)), agora, p.id).run();
  }
  return results.length;
}

/** Chamado pelo cron a cada 10 minutos. */
export async function rodarInstagram(env, { agora = Date.now(), f = fetch } = {}) {
  let c = await conta(env);
  if (!c) return { conectado: false };
  // o token vale 60 dias: renova toda semana
  if (c.token.startsWith("IG") && agora - c.renovado > 7 * DIA) {
    try {
      const r = await pedir(f, `${API}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(c.token)}`);
      if (r.access_token) {
        c = { ...c, token: r.access_token };
        await env.DB.prepare("UPDATE vt_instagram_conta SET dados = ?, renovado = ? WHERE id = 1").bind(await cifrar(env, { token: c.token, igUserId: c.igUserId }), agora).run();
      }
    } catch { /* o token atual segue valendo; tenta no próximo ciclo */ }
  }
  // parado no meio (o servidor caiu): antes de publicar pode repetir; durante a publicação, só conferindo
  await env.DB.prepare("UPDATE vt_instagram_posts SET status = 'aprovado', conteiner = '' WHERE status = 'enviando' AND atualizado < ?").bind(agora - 15 * 60_000).run();
  await env.DB.prepare("UPDATE vt_instagram_posts SET status = 'conferir', erro = 'A publicação foi interrompida. Confira no perfil.' WHERE status = 'publicando' AND atualizado < ?").bind(agora - 15 * 60_000).run();
  const processando = (await env.DB.prepare("SELECT * FROM vt_instagram_posts WHERE status = 'processando' LIMIT 5").all()).results;
  for (const p of processando) await concluir(env, c, p, f, agora);
  const vencidos = (await env.DB.prepare("SELECT * FROM vt_instagram_posts WHERE status = 'aprovado' AND quando <= ? ORDER BY quando LIMIT 3").bind(agora).all()).results;
  for (const p of vencidos) await enviar(env, c, p, f, agora);
  await lerMetricas(env, c, f, agora);
  return { conectado: true };
}

export async function atualizarMetricas(env, { agora = Date.now(), f = fetch } = {}) {
  const c = await conta(env);
  if (!c) throw new ErroLoja(409, "sem_conta", "Conecte o Instagram primeiro.");
  return { atualizados: await lerMetricas(env, c, f, agora, { forcar: true }) };
}
