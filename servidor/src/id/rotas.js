// Rotas do Vetorial ID: /id (tela de login) e /id/* (API).
import { contarEtapa } from "../dev/funil.js";
import { estadoDaAssinatura, iniciarCobranca } from "../loja/assinatura.js";
import { ErroLoja, comPrivilegios } from "../loja/lojas.js";
import { contaComAcesso, MSG_SEM_ACESSO } from "./acesso.js";
import { emitirSelo, chavePublicaDoSelo } from "./selo.js";
import { canaisDisponiveis } from "./envio.js";
import { ErroId, barrarApk, conferirRecuperacao, definirRecuperacao, estadoDaRecuperacao, apagarPropriaConta, perguntaSecreta, recuperarPorSegredo, cadastrar, confirmarRecuperacao, existeConta, pedirRecuperacao, salvarTelefone, perfilPublico, salvarPerfil, tokenDeApp, encerrarSessao, entrar, gravarSync, lerSync, listarDispositivos, reativar, removerDispositivo, renovarToken, tokenDoPedido, validarSessao } from "./conta.js";
import { paginaDeLogin, paginaSso } from "./pagina.js";
import { ehAdmin } from "../dev/admin.js";
import { comCors, preflight, origensPermitidas } from "../ia/cors.js";
import { tratarForge, ErroForge } from "../one/forge.js";
import { tratarConexaoGithub, retornoDoGithub, fonteGithubDoUsuario } from "../one/github-usuario.js";
import { tratarAcoes, ErroAcoes } from "../one/acoes.js";
import { tratarOrbit, ErroOrbit } from "../one/orbit.js";

// CORS de verdade vem de ia/cors.js (lista de origens), aplicado na porta de entrada de cada rota.
const CORS = {};
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS } });
/** O que a conta sem plano pode sincronizar: os apps gratuitos. */
const SYNC_GRATIS = new Set(["velox", "velox-tema", "velox-senhas", "marvin-modos", "marvin-memoria", "mudanux"]); // marvin-modos: os modos do Marvin (gamer, dev, ao vivo); marvin-memoria: como chamar a pessoa, a cidade e o que ela pediu para guardar; mudanux: a lista de equivalentes do Mudanux (app grátis)
export const ehRotaDoId = (c) => c === "/id" || c.startsWith("/id/");

async function corpo(req) {
  const t = await req.text();
  if (t.length > 100_000) throw new ErroId(413, "corpo_grande", "Pedido grande demais.");
  try {
    const d = JSON.parse(t || "{}");
    if (!d || typeof d !== "object" || Array.isArray(d)) throw 0;
    return d;
  } catch {
    throw new ErroId(400, "json_invalido", "O corpo precisa ser um JSON válido.");
  }
}

async function licenca(env, usuario, origem, gerar, gateway, pacote, dispositivo = "", forma = "recorrente", retorno = "") {
  const loja = usuario.loja ? await comPrivilegios(env, await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(usuario.loja).first()) : null;
  if (!loja) return { acesso: false, plano: "sem_loja", selo: await emitirSelo(env, usuario, { acesso: false }, Date.now(), dispositivo) };
  const e = await estadoDaAssinatura(env, loja);
  const vencendo = !e.emTeste && e.diasPagosRestantes <= 3 || e.emTeste && e.diasDeTesteRestantes <= 2;
  const r = { ...e, renovar: vencendo, selo: await emitirSelo(env, usuario, e, Date.now(), dispositivo) };
  if (gerar) r.cobranca = await iniciarCobranca(env, loja, gateway || "mercadopago", origem, Date.now(), pacote, usuario.email, forma === "avulso" || forma === "anual" ? forma : "recorrente", retorno);
  return r;
}

/** Toda entrada devolve junto o selo de licença assinado (o app confere offline). */
async function comLicenca(env, r, origem) {
  const u = await env.DB.prepare("SELECT * FROM usuarios WHERE id = ?").bind(r.usuario.id).first();
  const l = await licenca(env, u, origem, false, undefined, undefined, r.dispositivo);
  return { ...r, licenca: { acesso: l.acesso, emTeste: l.emTeste, diasDeTesteRestantes: l.diasDeTesteRestantes, fimDoAcesso: l.fimDoAcesso }, selo: l.selo };
}

export async function tratarId(req, env, url, caminho) {
  const origemReq = req.headers.get("origin");
  if (req.method === "OPTIONS") return preflight(origemReq, env, { propria: url.origin, metodos: "GET,POST,PUT,DELETE,OPTIONS" });
  return comCors(await tratarIdInterno(req, env, url, caminho), origemReq, env, url.origin);
}

async function tratarIdInterno(req, env, url, caminho) {
  const origem = url.origin;
  try {
    if (caminho === "/id/sso" && req.method === "GET") { // entrada sem digitar a senha de novo, se este aparelho já está logado
      return new Response(paginaSso(origensPermitidas(env)), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'", "referrer-policy": "no-referrer", "x-frame-options": "DENY" } });
    }
    if (caminho === "/id" && req.method === "GET") {
      const origens = origensPermitidas(env);
      return new Response(paginaDeLogin(origens), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'", "referrer-policy": "no-referrer", "x-frame-options": "DENY" } });
    }
    if (caminho === "/id/cadastrar" && req.method === "POST") {
      const d = await corpo(req);
      barrarApk(env, req, d);
      if (ehAdmin(env, d.email)) throw new ErroId(403, "email_reservado", "Esse e-mail é reservado à administração da Vetorial Tech.");
      let lojaExistente = null;
      const t = tokenDoPedido(req);
      if (/^vl_[a-f0-9]{48}$/.test(t)) {
        const { lojaDoPedido } = await import("../loja/lojas.js");
        lojaExistente = await lojaDoPedido(env, req); // quem já usa a Mayvis AI liga a loja atual à conta
      }
      // Senha de 6 números + pergunta secreta são obrigatórias no cadastro (recuperar a senha sem e-mail).
      if (d.recuperacao) conferirRecuperacao(d.recuperacao);
      else if (String(d.app || "venus") !== "venus") throw new ErroId(400, "recuperacao_obrigatoria", "Crie a senha de recuperação (6 números) e a pergunta secreta para terminar o cadastro.");
      const novo = await cadastrar(env, { ...d, lojaExistente, exigirTelefone: false, ip: req.headers.get("cf-connecting-ip") || "", recuperacao: d.recuperacao || null });
      // funil: só soma 1 no dia e na origem (o app chama sem "canal" e conta como app). Não guarda nada da pessoa.
      await contarEtapa(env, "cadastro", d.canal === undefined ? "app" : d.canal);
      return json(await comLicenca(env, novo, origem), 201);
    }
    if (caminho === "/id/entrar" && req.method === "POST") {
      const d = await corpo(req);
      barrarApk(env, req, d);
      return json(await comLicenca(env, await entrar(env, { ...d, ip: req.headers.get("cf-connecting-ip") || "" }), origem));
    }
    if (caminho === "/id/chave-publica" && req.method === "GET") return json({ alg: "Ed25519", x: await chavePublicaDoSelo(env) });
    if (caminho === "/id/recuperar/canais" && req.method === "GET") return json({ canais: canaisDisponiveis(env) });
    if (caminho === "/id/recuperar/existe" && req.method === "POST") return json(await existeConta(env, await corpo(req), req.headers.get("cf-connecting-ip") || ""));
    if (caminho === "/id/recuperar/pergunta" && req.method === "POST") return json(await perguntaSecreta(env, await corpo(req), req.headers.get("cf-connecting-ip") || ""));
    if (caminho === "/id/recuperar/segredo" && req.method === "POST") return json(await recuperarPorSegredo(env, await corpo(req), req.headers.get("cf-connecting-ip") || ""));
    if (caminho === "/id/recuperar/pedir" && req.method === "POST") return json(await pedirRecuperacao(env, await corpo(req), req.headers.get("cf-connecting-ip") || ""));
    if (caminho === "/id/recuperar/confirmar" && req.method === "POST") return json(await confirmarRecuperacao(env, { ...(await corpo(req)), ip: req.headers.get("cf-connecting-ip") || "" }));
    if (caminho === "/id/reativar" && req.method === "POST") return json(await reativar(env, tokenDoPedido(req), (await corpo(req)).encerrar));

    // Volta do GitHub ao conectar o Forge do Vetorial One: redirecionamento do
    // navegador, sem sessão no cabeçalho; o "state" de uso único liga à conta.
    if (caminho === "/id/forge/github/retorno" && req.method === "GET") return retornoDoGithub(env, url);
    const ctx = await validarSessao(env, req, {});
    if (caminho === "/id/ping" && req.method === "POST") {
      const l = await licenca(env, ctx.usuario, origem, false, undefined, undefined, ctx.dispositivo);
      // "último uso": só o batimento de quem tem acesso (a tela de bloqueio consulta a licença, não manda batimento)
      if (l.acesso) await env.DB.prepare("UPDATE dispositivos SET usado = ? WHERE id = ?").bind(Date.now(), ctx.dispositivo).run();
      return json({ ok: true, ativa: true, selo: l.selo, perfil: ctx.usuario.atualizado || 0, admin: ehAdmin(env, ctx.usuario.email), licenca: { acesso: l.acesso, renovar: !!l.renovar } });
    }
    if (caminho === "/id/verificar" && req.method === "GET") { // para o Vlop Clean e o RoyalHub validarem o login
      return json({ usuario: perfilPublico(ctx.usuario), app: null, sessao: ctx.sessao, licenca: await licenca(env, ctx.usuario, origem, false, undefined, undefined, ctx.dispositivo) });
    }
    if (caminho === "/id/conta" && req.method === "GET") { // tudo para o avatar: perfil, licença e este aparelho
      const lic = await licenca(env, ctx.usuario, origem, false);
      return json({ usuario: perfilPublico(ctx.usuario), licenca: lic, sessao: ctx.sessao, dispositivo: ctx.dispositivo, admin: ehAdmin(env, ctx.usuario.email), recuperacao: (await estadoDaRecuperacao(env, ctx.usuario.id)).configurada });
    }
    if (caminho === "/id/apagar-conta" && req.method === "POST") return json(await apagarPropriaConta(env, ctx, await corpo(req)));
    if (caminho === "/id/recuperacao" && req.method === "GET") return json(await estadoDaRecuperacao(env, ctx.usuario.id));
    if (caminho === "/id/recuperacao" && req.method === "PUT") return json(await definirRecuperacao(env, ctx, await corpo(req)));
    if (caminho === "/id/telefone" && req.method === "PUT") return json(await salvarTelefone(env, ctx, (await corpo(req)).telefone));
    if (caminho === "/id/perfil" && req.method === "PUT") return json({ usuario: await salvarPerfil(env, ctx, await corpo(req)) });
    if (caminho === "/id/app-token" && req.method === "POST") return json(await tokenDeApp(env, ctx, String((await corpo(req)).app || "")));
    if (caminho === "/id/github" && req.method === "GET") {
      // Desligado em 2026-12-14: o GITHUB_TOKEN do servidor NUNCA sai do Worker
      // (antes ia para o administrador, e uma sessão roubada levava o token junto).
      // O DeepNux conecta o Painel Dev com um token do próprio desenvolvedor,
      // guardado só no computador. A rota fica para os apps antigos lerem o aviso.
      if (!ehAdmin(env, ctx.usuario.email)) throw new ErroId(403, "nao_admin", "Só o administrador usa o GitHub do servidor.");
      throw new ErroId(410, "github_desligado", "O token do GitHub não sai mais do servidor. No Painel Dev do DeepNux, conecte com um token seu, só de leitura.");
    }
    // Forge do Vetorial One (somente leitura): proxy do GitHub com o token do
    // servidor; o navegador nunca recebe o token. Ver src/one/forge.js.
    const conexao = await tratarConexaoGithub(env, {
      caminho, url, metodo: req.method, usuario: ctx.usuario.id,
      ehAdministrador: ehAdmin(env, ctx.usuario.email), lerCorpo: () => corpo(req),
    });
    if (conexao) return json(conexao);
    const forge = await tratarForge(env, {
      caminho, url, metodo: req.method, ehAdministrador: ehAdmin(env, ctx.usuario.email),
      fonteUsuario: () => fonteGithubDoUsuario(env, ctx.usuario.id),
    });
    if (forge) return json(forge);
    // Registro das ações da Mayvis no Vetorial One (da própria conta). Ver src/one/acoes.js.
    const acoes = await tratarAcoes(env, { caminho, url, metodo: req.method, ctx, lerCorpo: () => corpo(req) });
    if (acoes) return json(acoes, req.method === "POST" ? 201 : 200);
    // Orbit do Vetorial One: aparelhos ligados e envios entre eles. Ver src/one/orbit.js.
    const orbit = await tratarOrbit(env, {
      caminho, metodo: req.method, ctx, lerCorpo: () => corpo(req),
      lerBytes: async () => new Uint8Array(await req.arrayBuffer()), tamanho: Number(req.headers.get("content-length") || 0),
    });
    if (orbit instanceof Response) return orbit; // partes de arquivo da ponte (bytes cifrados)
    if (orbit) return json(orbit);
    if (caminho === "/id/eu" && req.method === "GET") return json({ id: ctx.usuario.id, email: ctx.usuario.email, nome: ctx.usuario.nome, loja: ctx.usuario.loja });
    if (caminho === "/id/renovar" && req.method === "POST") return json({ ...(await renovarToken(env, ctx)), licenca: await licenca(env, ctx.usuario, origem, false, undefined, undefined, ctx.dispositivo) });
    if (caminho === "/id/sair" && req.method === "POST") { await encerrarSessao(env, ctx.usuario.id, ctx.sessao, "saiu"); return json({ ok: true }); }
    if (caminho === "/id/dispositivos" && req.method === "GET") return json(await listarDispositivos(env, ctx));
    let m = /^\/id\/dispositivos\/([a-f0-9]{64})$/.exec(caminho);
    if (m && req.method === "DELETE") {
      if (m[1] === ctx.dispositivo) throw new ErroId(400, "dispositivo_atual", "Para sair deste aparelho use Sair.");
      return json({ ok: await removerDispositivo(env, ctx.usuario.id, m[1]) });
    }
    m = /^\/id\/sessoes\/([a-f0-9]{24})\/encerrar$/.exec(caminho);
    if (m && req.method === "POST") return json({ ok: await encerrarSessao(env, ctx.usuario.id, m[1], "encerrada_remotamente") });
    if (caminho === "/id/licenca" && req.method === "GET") {
      const g = url.searchParams.get("gerar") === "1";
      return json(await licenca(env, ctx.usuario, origem, g, url.searchParams.get("gateway"), url.searchParams.get("pacote") || "venus", "", url.searchParams.get("forma") || "recorrente", url.searchParams.get("retorno") || ""));
    }
    // Quem não tem plano (conta só dos apps grátis, Vixial e Vyntenial) sincroniza apenas os dados desses apps.
    const semPlano = caminho.startsWith("/id/sync") && !(await contaComAcesso(env, ctx.usuario));
    if (caminho === "/id/sync" && req.method === "GET") {
      const r = await lerSync(env, ctx, Number(url.searchParams.get("desde")) || 0);
      return json(semPlano ? { ...r, docs: r.docs.filter((d) => SYNC_GRATIS.has(d.chave)) } : r);
    }
    m = /^\/id\/sync\/([a-z-]{3,20})$/.exec(caminho);
    if (m && semPlano && !SYNC_GRATIS.has(m[1])) throw new ErroId(402, "teste_acabou", MSG_SEM_ACESSO);
    if (m && req.method === "PUT") {
      const d = await corpo(req);
      return json(await gravarSync(env, ctx, m[1], d.valor, d.versao ?? 0));
    }
    return json({ error: "não encontrado" }, 404);
  } catch (e) {
    if (e instanceof ErroAcoes) return json({ error: e.message, codigo: e.codigo }, e.status);
    if (e instanceof ErroOrbit) return json({ error: e.message, codigo: e.codigo }, e.status);
    if (e instanceof ErroForge) return json({ error: e.message, codigo: e.codigo, ...(e.dados || {}) }, e.status);
    if (e instanceof ErroLoja) return json({ error: e.message, codigo: e.codigo, ...(e.dados || {}) }, e.status);
    console.error("id", caminho, e && e.stack ? e.stack : e);
    return json({ error: "erro interno" }, 500);
  }
}
