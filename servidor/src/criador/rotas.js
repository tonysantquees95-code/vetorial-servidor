// Criador de sites da Valenial AI: salvar o projeto, publicar, pausar e guardar.
//  - salvar pede o Vetorial ID (pode ser pela página do site, sem gastar o teste);
//  - o site só vai ao ar depois que a conta entrou na Valenial AI e enquanto ela tem acesso à Valenial AI (teste ou plano);
//  - sem acesso, a página pública PAUSA sozinha (conferido a cada visita) e volta quando a pessoa assina;
//  - o projeto fica salvo por 90 dias depois da pausa (a faxina diária apaga os vencidos).
// "no_ar" é a cópia publicada: editar e salvar não muda o site no ar até a pessoa publicar de novo.
import { ErroId, validarSessao } from "../id/conta.js";
import { acessoLiberado, comPrivilegios } from "../loja/lojas.js";
import { numeroWhats, slugDe } from "../catalogo/dados.js";
import { aleatorio } from "../loja/cripto.js";
import { faltaParaPublicar, imagemValida, MAX_FOTO, normalizarProjeto } from "./projeto.js";
import { paginaDoSite, paginaPausada, paginaNaoAchei } from "./pagina.js";

export const DIAS_GUARDADO = 90;
const DIA = 86_400_000;
const MAX_FOTOS = 40;
const RESERVADOS = new Set(["admin", "api", "app", "www", "vitrine", "painel", "dev", "login", "suporte", "vetorial", "venus", "loja", "site", "teste", "criar", "pausado"]);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,OPTIONS" };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS } });

const PUBLICA = /^\/m\/([a-z0-9-]{3,40})(?:\/f\/([a-z0-9]{24}))?$/;
export const ehRotaDoCriador = (c) => PUBLICA.test(c) || c === "/criador" || c.startsWith("/criador/");

/** 24 letras e números sorteados. */
const idNovo = () => aleatorio(12);

/** A conta pode manter o site no ar agora? (teste correndo ou plano com a Valenial AI) */
async function lojaDaConta(env, usuario) {
  if (!usuario?.loja) return null;
  return comPrivilegios(env, await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(usuario.loja).first());
}
/** Esta conta tem site feito nas versões anteriores? Eles continuam no ar; o criador só mostra o caminho para editar. */
async function sitesAntigos(env, usuario) {
  const vitrine = await env.DB.prepare("SELECT 1 AS x FROM sites_vitrine WHERE usuario = ?").bind(usuario.id).first();
  const meu = usuario.loja ? await env.DB.prepare("SELECT 1 AS x FROM site_config WHERE loja IN (SELECT id FROM lojas WHERE id = ? OR matriz = ?) LIMIT 1").bind(usuario.loja, usuario.loja).first() : null;
  return { meuSite: !!meu, vitrine: !!vitrine };
}
const temVenus = (loja, agora) => !!loja && acessoLiberado(loja, agora);
/** Quando o projeto pode ser apagado: 90 dias depois do fim do acesso (ou da última vez que foi salvo, o que for mais tarde). */
export const apagaEm = (loja, atualizado) => Math.max(loja?.trial_fim || 0, loja?.ativo_ate || 0, atualizado || 0) + DIAS_GUARDADO * DIA;

async function resumo(env, usuario, l, origem, agora) {
  const loja = await lojaDaConta(env, usuario);
  const venus = temVenus(loja, agora);
  const publicado = !!l?.no_ar;
  return {
    projeto: l ? JSON.parse(l.dados) : null,
    publicado, link: publicado ? `${origem}/m/${l.slug}` : null,
    mudancasPendentes: publicado && l.no_ar !== l.dados,
    conta: { email: usuario.email, nome: usuario.nome },
    antigos: await sitesAntigos(env, usuario),
    situacao: {
      entrouNaVenus: !!usuario.entrou_venus, venus, testeAindaNaoComecou: !!loja?.teste_pendente,
      noAr: publicado && venus, pausado: publicado && !venus,
      apagaEm: l && !venus ? apagaEm(loja, l.atualizado) : null, diasGuardado: DIAS_GUARDADO,
    },
  };
}

/** Confere se todas as fotos enviadas que o projeto cita são desta conta. */
async function fotosDaConta(env, usuario, ids) {
  const { results } = await env.DB.prepare("SELECT id FROM sites_criados_fotos WHERE usuario = ?").bind(usuario).all();
  const minhas = new Set(results.map((r) => r.id));
  return { minhas, faltam: ids.filter((i) => !minhas.has(i)) };
}

async function lerCorpo(req, max) {
  if (Number(req.headers.get("content-length") || 0) > max) throw new ErroId(413, "grande", "Pedido grande demais.");
  const t = await req.text();
  if (t.length > max) throw new ErroId(413, "grande", "Pedido grande demais.");
  try { return JSON.parse(t || "{}"); } catch { throw new ErroId(400, "json_invalido", "O corpo precisa ser um JSON válido."); }
}

async function paginaPublica(env, slug, foto, agora) {
  const l = await env.DB.prepare("SELECT s.*, u.loja AS loja_da_conta, u.bloqueado, u.email FROM sites_criados s JOIN usuarios u ON u.id = s.usuario WHERE s.slug = ?").bind(slug).first();
  if (!l || !l.no_ar || l.bloqueado) return paginaNaoAchei();
  if (!temVenus(await lojaDaConta(env, { loja: l.loja_da_conta }), agora)) return paginaPausada();
  const p = JSON.parse(l.no_ar);
  if (foto) {
    // só sai foto que está no site publicado
    if (!l.no_ar.includes(`"f:${foto}"`)) return paginaNaoAchei();
    const f = await env.DB.prepare("SELECT tipo, dados FROM sites_criados_fotos WHERE id = ? AND usuario = ?").bind(foto, l.usuario).first();
    if (!f) return paginaNaoAchei();
    return new Response(Uint8Array.from(atob(f.dados), (c) => c.charCodeAt(0)), { headers: { "content-type": f.tipo, "cache-control": "public, max-age=300", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" } });
  }
  await env.DB.prepare("UPDATE sites_criados SET visitas = visitas + 1 WHERE id = ?").bind(l.id).run();
  return paginaDoSite(p, { slug, whats: numeroWhats(p.zap) });
}

async function reservarEndereco(env, l, nome) {
  if (l.slug) return l.slug; // o endereço não muda depois de divulgado
  let base = slugDe(nome);
  if (base.length < 3 || RESERVADOS.has(base)) base = `${base.length >= 3 ? base : "minha-loja"}-${aleatorio(2)}`;
  for (let i = 0; i < 6; i++) {
    const slug = i === 0 ? base : `${base.slice(0, 34)}-${aleatorio(2)}`;
    try {
      await env.DB.prepare("UPDATE sites_criados SET slug = ? WHERE id = ? AND slug IS NULL").bind(slug, l.id).run();
      return (await env.DB.prepare("SELECT slug FROM sites_criados WHERE id = ?").bind(l.id).first()).slug;
    } catch (e) { if (!/UNIQUE/i.test(String(e?.message || e))) throw e; }
  }
  throw new ErroId(409, "endereco", "Não consegui reservar o endereço agora. Tente de novo.");
}

export async function tratarCriador(req, env, url, caminho, agora = Date.now()) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    const m = PUBLICA.exec(caminho);
    if (m) return req.method === "GET" || req.method === "HEAD" ? await paginaPublica(env, m[1], m[2], agora) : json({ error: "não encontrado" }, 404);

    const { usuario } = await validarSessao(env, req, { agora });
    const meu = () => env.DB.prepare("SELECT * FROM sites_criados WHERE usuario = ?").bind(usuario.id).first();

    if (caminho === "/criador/projeto" && req.method === "GET") {
      const l = await meu();
      const r = await resumo(env, usuario, l, url.origin, agora);
      // as fotos enviadas vão junto, para a prévia funcionar em qualquer aparelho
      r.fotos = {};
      if (l) {
        const { results } = await env.DB.prepare("SELECT id, tipo, dados FROM sites_criados_fotos WHERE usuario = ?").bind(usuario.id).all();
        for (const f of results) if (l.dados.includes(`"f:${f.id}"`)) r.fotos[`f:${f.id}`] = `data:${f.tipo};base64,${f.dados}`;
      }
      return json(r);
    }

    if (caminho === "/criador/foto" && req.method === "POST") {
      const img = imagemValida((await lerCorpo(req, Math.ceil(MAX_FOTO * 4 / 3) + 1000)).dados);
      if (!img) return json({ error: "Use uma imagem JPG, PNG ou WEBP leve.", codigo: "imagem" }, 400);
      // cheio: antes de recusar, solta as fotos que não estão no projeto salvo nem no site no ar
      const contar = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM sites_criados_fotos WHERE usuario = ?").bind(usuario.id).first()).n;
      if ((await contar()) >= MAX_FOTOS) await soltarFotos(env, usuario.id, agora - 10 * 60_000);
      const id = idNovo();
      // o limite é conferido no próprio INSERT
      const r = await env.DB.prepare("INSERT INTO sites_criados_fotos (id, usuario, tipo, dados, criado) SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM sites_criados_fotos WHERE usuario = ?) < ?")
        .bind(id, usuario.id, img.tipo, img.dados, agora, usuario.id, MAX_FOTOS).run();
      if (!r.meta.changes) return json({ error: "Muitas fotos de uma vez. Salve o projeto e tente de novo em alguns minutos.", codigo: "limite_fotos" }, 429);
      return json({ foto: `f:${id}` }, 201);
    }

    if (caminho === "/criador/projeto" && req.method === "PUT") {
      const { erros, projeto, fotos } = normalizarProjeto((await lerCorpo(req, 60_000)).projeto);
      if (erros.length) return json({ error: erros[0], erros }, 400);
      if ((await fotosDaConta(env, usuario.id, fotos)).faltam.length) return json({ error: "Uma das fotos não foi encontrada. Envie de novo.", codigo: "foto" }, 400);
      await env.DB.prepare("INSERT INTO sites_criados (id, usuario, dados, criado, atualizado) VALUES (?, ?, ?, ?, ?) ON CONFLICT(usuario) DO UPDATE SET dados = excluded.dados, atualizado = excluded.atualizado")
        .bind(idNovo(), usuario.id, JSON.stringify(projeto), agora, agora).run();
      return json({ ok: true, ...(await resumo(env, usuario, await meu(), url.origin, agora)) });
    }

    if (caminho === "/criador/publicar" && req.method === "POST") {
      const corpo = await lerCorpo(req, 2000);
      const l = await meu();
      if (!l) return json({ error: "Salve o projeto antes de publicar.", codigo: "sem_projeto" }, 409);
      if (!usuario.entrou_venus) return json({ error: "Para publicar, entre na Valenial AI com esta mesma conta.", codigo: "entre_na_venus" }, 403);
      if (!temVenus(await lojaDaConta(env, usuario), agora)) return json({ error: "Seu teste terminou. Assine a Valenial AI para publicar; o projeto continua salvo.", codigo: "assinatura" }, 403);
      if (corpo.conferi !== true) return json({ error: "Confirme que você conferiu os preços, os itens e as fotos.", codigo: "conferir" }, 400);
      // confere de novo o que está guardado
      const { erros, projeto } = normalizarProjeto(JSON.parse(l.dados));
      const falta = [...erros, ...(projeto ? faltaParaPublicar(projeto) : [])];
      if (falta.length) return json({ error: falta[0], erros: falta, codigo: "incompleto" }, 400);
      await reservarEndereco(env, l, projeto.nome);
      await env.DB.prepare("UPDATE sites_criados SET no_ar = dados WHERE id = ?").bind(l.id).run();
      await soltarFotos(env, usuario.id, agora - 10 * 60_000);
      return json({ ok: true, ...(await resumo(env, usuario, await meu(), url.origin, agora)) });
    }

    if (caminho === "/criador/despublicar" && req.method === "POST") {
      await env.DB.prepare("UPDATE sites_criados SET no_ar = '', atualizado = ? WHERE usuario = ?").bind(agora, usuario.id).run();
      return json({ ok: true, ...(await resumo(env, usuario, await meu(), url.origin, agora)) });
    }
    return json({ error: "não encontrado" }, 404);
  } catch (e) {
    if (e instanceof ErroId) return json({ error: e.message, codigo: e.codigo }, e.status);
    console.error("criador", caminho, e && e.stack ? e.stack : e);
    return json({ error: "erro interno" }, 500);
  }
}

/** Apaga fotos antigas que não aparecem no projeto salvo nem no site publicado. */
async function soltarFotos(env, usuario, antesDe) {
  const l = await env.DB.prepare("SELECT dados, no_ar FROM sites_criados WHERE usuario = ?").bind(usuario).first();
  const usados = l ? l.dados + l.no_ar : "";
  const { results } = await env.DB.prepare("SELECT id FROM sites_criados_fotos WHERE usuario = ? AND criado < ?").bind(usuario, antesDe).all();
  for (const f of results) if (!usados.includes(`"f:${f.id}"`)) await env.DB.prepare("DELETE FROM sites_criados_fotos WHERE id = ? AND usuario = ?").bind(f.id, usuario).run();
}

/** Faxina diária: projetos pausados há mais de 90 dias e fotos soltas de quem nunca salvou. Os sites antigos não passam por aqui. */
export async function apagarProjetosVencidos(env, agora = Date.now()) {
  const corte = agora - DIAS_GUARDADO * DIA;
  const { results } = await env.DB.prepare("SELECT s.id, s.usuario, s.atualizado, u.loja AS loja_da_conta FROM sites_criados s JOIN usuarios u ON u.id = s.usuario WHERE s.atualizado < ?").bind(corte).all();
  let apagados = 0;
  for (const p of results) {
    const loja = await lojaDaConta(env, { loja: p.loja_da_conta });
    if (temVenus(loja, agora) || agora < apagaEm(loja, p.atualizado)) continue;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sites_criados_fotos WHERE usuario = ?").bind(p.usuario),
      env.DB.prepare("DELETE FROM sites_criados WHERE id = ?").bind(p.id),
    ]);
    apagados++;
  }
  await env.DB.prepare("DELETE FROM sites_criados_fotos WHERE criado < ? AND usuario NOT IN (SELECT usuario FROM sites_criados)").bind(agora - 7 * DIA).run();
  return apagados;
}
