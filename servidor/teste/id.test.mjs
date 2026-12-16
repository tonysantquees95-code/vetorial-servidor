import test from "node:test";
import assert from "node:assert/strict";
import { bancoDeTeste } from "./d1.mjs";
import { cadastrar, entrar, validarSessao, reativar, encerrarSessao, listarDispositivos, gravarSync, lerSync, renovarToken, TTL_ATIVA_MS, limpezaDeSessoes } from "../src/id/conta.js";
import { verificar } from "../src/id/jwt.js";
import { tratarId } from "../src/id/rotas.js";
import { lojaDoPedido } from "../src/loja/lojas.js";

process.removeAllListeners("warning");
const ENV = () => ({ DB: bancoDeTeste(), CHAVE_COFRE: "chave-de-teste-bem-longa-123", ORIGENS_PERMITIDAS: "https://app.exemplo" });
const disp = (n, plataforma = "android") => ({ id: `aparelho-${n}-xxxxxxxx`, nome: `Aparelho ${n}`, plataforma });
const req = (token, url = "https://v.test/id/ping", init = {}) => new Request(url, { method: "POST", ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers || {}) } });
const erro = async (p) => { try { await p; } catch (e) { return e; } assert.fail("era para falhar"); };
const T0 = 1_800_000_000_000;

async function conta(env) {
  return cadastrar(env, { email: "Toni@Exemplo.com", senha: "senha-forte-1", nome: "Toni", dispositivo: disp(1) }, T0);
}

test("cadastra, cria a loja com teste grátis e devolve um JWT válido", async () => {
  const env = ENV();
  const r = await conta(env);
  const d = await verificar(env, r.token, T0);
  assert.equal(d.sub, r.usuario.id);
  assert.equal(r.usuario.email, "toni@exemplo.com");
  const u = await env.DB.prepare("SELECT loja FROM usuarios").first();
  assert.ok(u.loja);
  assert.equal((await erro(cadastrar(env, { email: "toni@exemplo.com", senha: "outra-senha-1", dispositivo: disp(2) }, T0))).codigo, "email_em_uso");
  assert.equal((await erro(cadastrar(env, { email: "x@y.com", senha: "curta", dispositivo: disp(2) }, T0))).codigo, "senha_curta");
});

test("JWT adulterado ou vencido é recusado; o mesmo token vale como token da loja", async () => {
  const env = ENV();
  const r = await conta(env);
  assert.equal(await verificar(env, r.token + "x", T0), null);
  assert.equal(await verificar(env, r.token, T0 + 31 * 86_400_000), null);
  const loja = await lojaDoPedido(env, req(r.token), T0);
  assert.ok(loja.id);
});

test("Vetorial One entra com app one, sem limite de aparelhos nem teste da Mayvis", async () => {
  const env = ENV();
  await cadastrar(env, {
    email: "toni@exemplo.com", senha: "senha-forte-1", nome: "Toni",
    dispositivo: disp(10, "web"), app: "one",
  }, T0);
  const loginOne = (n) => entrar(env, {
    email: "toni@exemplo.com", senha: "senha-forte-1",
    dispositivo: disp(n, "web"), app: "one",
  }, T0 + n);
  // 4 aparelhos web ao mesmo tempo: sem limite_dispositivos nem limite_simultaneo
  for (const n of [11, 12, 13, 14]) {
    const r = await loginOne(n);
    assert.equal(r.app, "one");
    assert.ok(r.token);
    const ctx = await validarSessao(env, req(r.token), { agora: T0 + n });
    assert.equal(ctx.app, "one");
  }
  const loja = await env.DB.prepare("SELECT trial_fim, teste_pendente FROM lojas").first();
  assert.equal(loja.teste_pendente, 1); // entrar no One não gasta o teste da Mayvis
});

test("senha errada: erro genérico e limite de tentativas", async () => {
  const env = ENV();
  await conta(env);
  for (let i = 0; i < 8; i++) assert.equal((await erro(entrar(env, { email: "toni@exemplo.com", senha: "errada-errada", dispositivo: disp(1) }, T0 + i))).codigo, "credenciais");
  assert.equal((await erro(entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(1) }, T0 + 10))).codigo, "muitas_tentativas");
  assert.equal((await erro(entrar(env, { email: "ninguem@exemplo.com", senha: "qualquer-uma-1", dispositivo: disp(1) }, T0))).codigo, "credenciais");
});

test("no máximo 3 aparelhos vinculados: o 4º precisa remover um", async () => {
  const env = ENV();
  await conta(env);
  const login = (n, extra = {}, t = T0 + n) => entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(n), ...extra }, t);
  await login(2, {}, T0 + 400_000); // o 1º fica inativo, assim a regra de 2 ativas não atrapalha este teste
  await login(3, {}, T0 + 800_000);
  const e = await erro(login(4, {}, T0 + 1_200_000));
  assert.equal(e.codigo, "limite_dispositivos");
  assert.equal(e.dados.dispositivos.length, 3);
  const ok = await login(4, { remover: e.dados.dispositivos[2].id }, T0 + 1_200_000);
  assert.ok(ok.token);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM dispositivos").first();
  assert.equal(n.n, 3);
});

test("no máximo 2 sessões ativas: o 3º aparelho recebe o aviso e pode encerrar uma", async () => {
  const env = ENV();
  const a = await conta(env);
  const login = (n, extra = {}, t = T0 + 1000) => entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(n), ...extra }, t);
  const b = await login(2);
  const e = await erro(login(3));
  assert.equal(e.codigo, "limite_simultaneo");
  assert.deepEqual(e.dados.opcoes, ["encerrar_sessao", "cancelar"]);
  assert.equal(e.dados.ativas.length, 2);
  const c = await login(3, { encerrar: b.sessao });
  assert.ok(c.token);
  // a sessão encerrada remotamente é recusada em qualquer pedido
  assert.equal((await erro(validarSessao(env, req(b.token), { agora: T0 + 2000 }))).codigo, "sessao_encerrada");
  assert.ok(await validarSessao(env, req(a.token), { agora: T0 + 2000 }));
});

test("sessão sem ping por 5 minutos deixa de contar e libera a vaga", async () => {
  const env = ENV();
  const a = await conta(env);
  await entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(2) }, T0 + 1000);
  const depois = T0 + TTL_ATIVA_MS + 60_000;
  // o aparelho 2 continua dando ping; o 1 sumiu
  const b = await env.DB.prepare("SELECT id FROM sessoes WHERE dispositivo != (SELECT dispositivo FROM sessoes WHERE id = ?)").bind(a.sessao).first();
  await env.DB.prepare("UPDATE sessoes SET ultimo_ping = ? WHERE id = ?").bind(depois - 1000, b.id).run();
  const c = await entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(3) }, depois);
  assert.ok(c.token);
  // o aparelho 1, ao acordar, encontra 2 sessões ativas: recebe o aviso (não volta sozinho)
  const e = await erro(validarSessao(env, req(a.token), { agora: depois + 1000 }));
  assert.equal(e.codigo, "limite_simultaneo");
  // aceitando encerrar o aparelho 3, volta
  await reativar(env, a.token, c.sessao, depois + 2000);
  assert.ok(await validarSessao(env, req(a.token), { agora: depois + 3000 }));
});

test("pedido normal faz o batimento (ping) da sessão", async () => {
  const env = ENV();
  const a = await conta(env);
  await validarSessao(env, req(a.token), { agora: T0 + 60_000 });
  const s = await env.DB.prepare("SELECT ultimo_ping FROM sessoes WHERE id = ?").bind(a.sessao).first();
  assert.equal(s.ultimo_ping, T0 + 60_000);
});

test("sair, renovar e listar dispositivos", async () => {
  const env = ENV();
  const a = await conta(env);
  const ctx = await validarSessao(env, req(a.token), { agora: T0 + 1000 });
  const r = await renovarToken(env, ctx, T0 + 1000);
  assert.ok(await verificar(env, r.token, T0 + 1000));
  const lista = await listarDispositivos(env, ctx, T0 + 1000);
  assert.equal(lista.dispositivos.length, 1);
  assert.ok(lista.dispositivos[0].atual && lista.dispositivos[0].ativo);
  await encerrarSessao(env, ctx.usuario.id, ctx.sessao, "saiu");
  assert.equal((await erro(validarSessao(env, req(a.token), { agora: T0 + 2000 }))).codigo, "sessao_encerrada");
});

test("sincronização: versão, conflito e leitura incremental", async () => {
  const env = ENV();
  const a = await conta(env);
  const ctx = await validarSessao(env, req(a.token), { agora: T0 + 1000 });
  const g = await gravarSync(env, ctx, "tema", { modelo: "cristal" }, 0, T0 + 1000);
  assert.equal(g.versao, 1);
  assert.equal((await erro(gravarSync(env, ctx, "tema", { modelo: "pulso" }, 0, T0 + 2000))).codigo, "versao_antiga");
  assert.equal((await gravarSync(env, ctx, "tema", { modelo: "pulso" }, 1, T0 + 3000)).versao, 2);
  assert.equal((await erro(gravarSync(env, ctx, "senha", "x", 0))).codigo, "chave_invalida");
  const l = await lerSync(env, ctx, T0 + 2500);
  assert.equal(l.docs.length, 1);
  assert.equal(l.docs[0].valor.modelo, "pulso");
});

test("rotas HTTP: login, aviso 409 com opções, tela de login e CORS", async () => {
  const env = ENV();
  const post = (c, corpo, token) => tratarId(new Request(`https://v.test${c}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(corpo) }), env, new URL(`https://v.test${c}`), c);
  const r1 = await post("/id/cadastrar", { email: "a@b.co", senha: "12345678", telefone: "51955554444", dispositivo: disp(1) });
  assert.equal(r1.status, 201);
  const t = (await r1.json()).token;
  await post("/id/entrar", { email: "a@b.co", senha: "12345678", dispositivo: disp(2) });
  const r3 = await post("/id/entrar", { email: "a@b.co", senha: "12345678", dispositivo: disp(3) });
  assert.equal(r3.status, 409);
  const j = await r3.json();
  assert.equal(j.codigo, "limite_simultaneo");
  assert.equal(j.ativas.length, 2);
  const eu = await tratarId(req(t, "https://v.test/id/eu", { method: "GET" }), env, new URL("https://v.test/id/eu"), "/id/eu");
  assert.equal(eu.status, 200);
  const ping = await post("/id/ping", {}, t);
  assert.equal((await ping.json()).ok, true);
  const pg = await tratarId(new Request("https://v.test/id"), env, new URL("https://v.test/id"), "/id");
  assert.match(await pg.text(), /Vetorial ID/);
  assert.match(pg.headers.get("content-security-policy"), /default-src 'none'/);
  const op = await tratarId(new Request("https://v.test/id/entrar", { method: "OPTIONS", headers: { origin: "capacitor://localhost", "access-control-request-method": "POST" } }), env, new URL("https://v.test/id/entrar"), "/id/entrar");
  assert.equal(op.status, 204);
  assert.equal(op.headers.get("access-control-allow-origin"), "capacitor://localhost");
  assert.match(op.headers.get("access-control-allow-headers"), /authorization/);
  const opNegado = await tratarId(new Request("https://v.test/id/entrar", { method: "OPTIONS", headers: { origin: "https://malvado.com" } }), env, new URL("https://v.test/id/entrar"), "/id/entrar");
  assert.equal(opNegado.status, 403);
  await limpezaDeSessoes(env, T0);
});

test("loja ligada à conta: o token antigo (vl_) deixa de valer, só o login do Vetorial ID", async () => {
  const env = ENV();
  const { registrarLoja } = await import("../src/loja/lojas.js");
  const r = await registrarLoja(env, { nome: "Antiga" }, T0);
  const loja = await env.DB.prepare("SELECT * FROM lojas WHERE id = ?").bind(r.id).first();
  const vl = new Request("https://v.test/x", { headers: { authorization: `Bearer ${r.token}` } });
  assert.equal((await lojaDoPedido(env, vl)).id, r.id); // antes de ligar, funciona
  const s = await cadastrar(env, { email: "velho@loja.com", senha: "senha-forte-1", dispositivo: disp(1), lojaExistente: loja }, T0);
  assert.equal((await erro(lojaDoPedido(env, vl))).codigo, "exige_vetorial_id");
  assert.equal((await lojaDoPedido(env, req(s.token))).id, r.id);
  assert.equal((await erro(cadastrar(env, { email: "outro@loja.com", senha: "senha-forte-1", dispositivo: disp(2), lojaExistente: loja }, T0))).codigo, "loja_ja_vinculada");
});

test("perfil: nome e foto editáveis, versão sobe e valida a foto", async () => {
  const env = ENV();
  const a = await conta(env);
  const ctx = await validarSessao(env, req(a.token), { agora: T0 + 1000 });
  const { salvarPerfil, fotoValida } = await import("../src/id/conta.js");
  const p = await salvarPerfil(env, ctx, { nome: "Toni Marques", foto: "https://img.exemplo/t.jpg" }, T0 + 5000);
  assert.deepEqual([p.nome, p.foto, p.atualizado], ["Toni Marques", "https://img.exemplo/t.jpg", T0 + 5000]);
  assert.equal((await erro(salvarPerfil(env, ctx, { foto: "javascript:alert(1)" }))).codigo, "foto_invalida");
  assert.equal(fotoValida("data:image/png;base64,iVBORw0KGgo="), true);
  assert.equal(fotoValida("data:text/html;base64,AAAA"), false);
  assert.equal(fotoValida("http://inseguro.com/a.png"), false);
  // o ping avisa os outros apps de que o perfil mudou
  const r = await tratarId(req(a.token, "https://v.test/id/ping"), env, new URL("https://v.test/id/ping"), "/id/ping");
  assert.equal((await r.json()).perfil, T0 + 5000);
  const c = await tratarId(req(a.token, "https://v.test/id/conta", { method: "GET" }), env, new URL("https://v.test/id/conta"), "/id/conta");
  const j = await c.json();
  assert.equal(j.usuario.nome, "Toni Marques");
  assert.ok("acesso" in j.licenca);
});

test("token de app da suíte: mesma sessão do aparelho, não ocupa outra vaga; sair derruba todos", async () => {
  const env = ENV();
  const a = await conta(env);
  const ctx = await validarSessao(env, req(a.token), { agora: T0 + 1000 });
  const { tokenDeApp } = await import("../src/id/conta.js");
  const t = await tokenDeApp(env, ctx, "vindex", T0 + 1000);
  const d = await verificar(env, t.token, T0 + 1000);
  assert.deepEqual([d.app, d.sid], ["vindex", a.sessao]);
  assert.equal((await erro(tokenDeApp(env, ctx, "malware"))).codigo, "app_invalido");
  const ok = await validarSessao(env, req(t.token), { agora: T0 + 2000 });
  assert.equal(ok.sessao, a.sessao);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessoes").first();
  assert.equal(n.n, 1);
  await encerrarSessao(env, ctx.usuario.id, ctx.sessao, "saiu");
  assert.equal((await erro(validarSessao(env, req(t.token), { agora: T0 + 3000 }))).codigo, "sessao_encerrada");
  const r = await tratarId(new Request("https://v.test/id/sso?app=vindex&voltar=https://vindex.vetorial.tech/"), env, new URL("https://v.test/id/sso"), "/id/sso");
  assert.match(await r.text(), /app-token/);
});

test("o dono (administrador) entra em quantos aparelhos e sessões quiser", async () => {
  const env = ENV();
  env.ADMIN_EMAIL = "dono@exemplo.com";
  await cadastrar(env, { email: "dono@exemplo.com", senha: "senha-forte-1", nome: "Dono", dispositivo: disp(1) }, T0);
  for (let n = 2; n <= 6; n++) await entrar(env, { email: "dono@exemplo.com", senha: "senha-forte-1", dispositivo: disp(n) }, T0 + n);
  const { results } = await env.DB.prepare("SELECT COUNT(*) AS n FROM dispositivos").all();
  assert.equal(results[0].n, 6);
  // um usuário comum continua com o limite
  await cadastrar(env, { email: "comum@exemplo.com", senha: "senha-forte-1", nome: "C", dispositivo: disp(11) }, T0);
  for (let n = 12; n <= 13; n++) await entrar(env, { email: "comum@exemplo.com", senha: "senha-forte-1", dispositivo: disp(n), encerrar: undefined }, T0 + n).catch(() => {});
  assert.equal((await erro(entrar(env, { email: "comum@exemplo.com", senha: "senha-forte-1", dispositivo: disp(14) }, T0 + 20))).codigo.startsWith("limite"), true);
});

// ---------------------------------------------------------------- trava: selo, telefone, recuperação
import { conferirSelo, chavePublicaDoSelo } from "../src/id/selo.js";
import { telefoneLimpo } from "../src/id/conta.js";
const cadastrarConta = cadastrar, entrarConta = entrar, bd = bancoDeTeste;

const D = (n) => ({ id: `aparelho-${n}-xxxxxxxx`, nome: "Cel", plataforma: "android" });
const mundo2 = () => ({ DB: bd(), CHAVE_COFRE: "chave-de-teste-bem-longa-123" });
const chamarId = async (env, metodo, caminho, corpo, token) => {
  const q = new Request("https://v.test" + caminho, { method: metodo, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const r = await tratarId(q, env, new URL(q.url), new URL(q.url).pathname);
  return { status: r.status, ...(await r.json()) };
};

test("telefone: aceita formatos comuns de celular BR e recusa o resto", () => {
  assert.equal(telefoneLimpo("(51) 99999-9999"), "+5551999999999");
  assert.equal(telefoneLimpo("+55 51 99999-9999"), "+5551999999999");
  assert.equal(telefoneLimpo("5199999"), "");
  assert.equal(telefoneLimpo("5133334444"), ""); // fixo
});

test("cadastro não exige celular (a recuperação é só por e-mail) e devolve selo assinado que só vale com a chave certa", async () => {
  const env = mundo2();
  const r = await chamarId(env, "POST", "/id/cadastrar", { email: "a@b.com", senha: "senha-forte-1", dispositivo: D(1) });
  assert.equal(r.status, 201);
  const c = await conferirSelo(env, r.selo);
  assert.equal(c.ac, true);
  assert.equal(c.teste, true);
  // adulterar o recibo (ex.: estender o fim do teste) invalida a assinatura
  const [p, a] = r.selo.split(".");
  const falso = JSON.parse(Buffer.from(p, "base64url").toString());
  falso.fim += 999999999999;
  assert.equal(await conferirSelo(env, `${Buffer.from(JSON.stringify(falso)).toString("base64url")}.${a}`), null);
  // outro servidor (outro segredo) não assina um selo aceito por este
  assert.notEqual(await chavePublicaDoSelo({ CHAVE_COFRE: "outra-chave-bem-longa-9999" }), await chavePublicaDoSelo(env));
});

test("depois dos 7 dias o selo vem com acesso falso", async () => {
  const env = mundo2();
  const T = Date.now();
  await cadastrarConta(env, { email: "t@b.com", senha: "senha-forte-1", telefone: "51988887777", dispositivo: D(2) }, T - 8 * 86_400_000);
  const e = await entrarConta(env, { email: "t@b.com", senha: "senha-forte-1", dispositivo: D(2), origem: "site" }, T);
  const l = await chamarId(env, "GET", "/id/licenca", null, e.token);
  assert.equal(l.acesso, false);
  assert.equal((await conferirSelo(env, l.selo)).ac, false);
});

test("o mesmo celular em outra conta não ganha outro teste grátis", async () => {
  const env = mundo2();
  await chamarId(env, "POST", "/id/cadastrar", { email: "um@b.com", senha: "senha-forte-1", telefone: "51977776666", dispositivo: D(3) });
  const r = await chamarId(env, "POST", "/id/cadastrar", { email: "dois@b.com", senha: "senha-forte-1", telefone: "(51) 97777-6666", dispositivo: D(4), origem: "site" });
  assert.equal(r.licenca.acesso, false);
});

test("recuperação: código por e-mail/SMS, 5 tentativas, troca a senha e derruba as sessões", async () => {
  const env = mundo2();
  const enviados = [];
  env.RESEND_API_KEY = "re_x"; env.TWILIO_SID = "AC"; env.TWILIO_TOKEN = "t"; env.TWILIO_DE = "+15550000";
  env.fetchEnvio = async (u, o) => { enviados.push({ u: String(u), corpo: String(o.body) }); return new Response("{}"); };
  const c = await chamarId(env, "POST", "/id/cadastrar", { email: "r@b.com", senha: "senha-forte-1", telefone: "51966665555", dispositivo: D(5) });
  // conta que não existe recebe a mesma resposta e nada é enviado
  assert.equal((await chamarId(env, "POST", "/id/recuperar/pedir", { email: "naoexiste@b.com", canal: "email" })).ok, true);
  assert.equal(enviados.length, 0);
  // a tela só libera o envio se o e-mail tem conta; e avisa quando o provedor recusa
  assert.equal((await chamarId(env, "POST", "/id/recuperar/existe", { email: "naoexiste@b.com" })).existe, false);
  assert.equal((await chamarId(env, "POST", "/id/recuperar/existe", { email: "R@b.com" })).existe, true);
  const antes = env.fetchEnvio;
  env.fetchEnvio = async () => new Response("{}", { status: 403 });
  assert.equal((await chamarId(env, "POST", "/id/recuperar/pedir", { email: "r@b.com", canal: "email" })).enviado, false);
  env.fetchEnvio = antes;
  assert.equal((await chamarId(env, "POST", "/id/recuperar/pedir", { email: "r@b.com", canal: "sms" })).ok, true);
  assert.match(enviados[0].u, /twilio/);
  assert.match(decodeURIComponent(enviados[0].corpo), /To=\+5551966665555/);
  const codigo = /código do Vetorial ID: (\d{6})/.exec(decodeURIComponent(enviados[0].corpo).replace(/\+/g, " "))[1];
  assert.equal((await chamarId(env, "POST", "/id/recuperar/confirmar", { email: "r@b.com", codigo: "000000", novaSenha: "nova-senha-9" })).codigo, "codigo_invalido");
  assert.equal((await chamarId(env, "POST", "/id/recuperar/confirmar", { email: "r@b.com", codigo, novaSenha: "curta" })).codigo, "senha_curta");
  assert.equal((await chamarId(env, "POST", "/id/recuperar/confirmar", { email: "r@b.com", codigo, novaSenha: "nova-senha-9" })).ok, true);
  assert.equal((await chamarId(env, "GET", "/id/eu", null, c.token)).status, 401); // sessão antiga caiu
  assert.equal((await chamarId(env, "POST", "/id/entrar", { email: "r@b.com", senha: "senha-forte-1", dispositivo: D(5) })).codigo, "credenciais");
  assert.ok((await chamarId(env, "POST", "/id/entrar", { email: "r@b.com", senha: "nova-senha-9", dispositivo: D(5) })).token);
  // o código só vale uma vez
  assert.equal((await chamarId(env, "POST", "/id/recuperar/confirmar", { email: "r@b.com", codigo, novaSenha: "outra-senha-9" })).codigo, "codigo_invalido");
});

test("recuperação sem provedor configurado avisa em vez de fingir", async () => {
  const env = mundo2();
  assert.equal((await chamarId(env, "POST", "/id/recuperar/pedir", { email: "x@b.com", canal: "sms" })).codigo, "canal_indisponivel");
});

test("trava no servidor: com o teste vencido, sincronização e IA respondem 402; o login e a licença continuam", async () => {
  const env = mundo2();
  const T = Date.now();
  await cadastrarConta(env, { email: "v@b.com", senha: "senha-forte-1", telefone: "51944443333", dispositivo: D(9) }, T - 9 * 86_400_000);
  const e = await entrarConta(env, { email: "v@b.com", senha: "senha-forte-1", dispositivo: D(9), origem: "site" }, T);
  assert.deepEqual((await chamarId(env, "GET", "/id/sync", null, e.token)).docs ?? [], []); // sem plano: só os dados dos apps grátis
  assert.equal((await chamarId(env, "PUT", "/id/sync/velox", { valor: { favoritos: [] }, versao: 0 }, e.token)).status, 200); // Vixial é grátis
  assert.equal((await chamarId(env, "PUT", "/id/sync/tema", { valor: {}, versao: 0 }, e.token)).codigo, "teste_acabou");
  assert.equal((await chamarId(env, "GET", "/id/licenca", null, e.token)).acesso, false);
  const { tratarProxyIA } = await import("../src/ia/proxy.js");
  const q = new Request("https://v.test/ia/v1/models", { headers: { authorization: `Bearer ${e.token}` } });
  assert.equal((await tratarProxyIA(q, env, {}, "/ia/v1/models")).status, 402);
});

test("teste grátis: fora da janela promocional, ou a conta acima do limite anti-robô da mesma rede, ou o mesmo aparelho já nascem pedindo pagamento", async () => {
  const env = mundo2();
  const T = Date.now();
  // quem já nasce sem teste recebe o bloqueio (402) no próprio cadastro: a conta existe, só não abre o app
  const cad = (n, extra = {}, ip = "200.1.1.1") => cadastrar(env, { email: `c${n}@b.com`, senha: "senha-forte-1", telefone: `5198000${String(n).padStart(4, "0")}`, dispositivo: D(100 + n), ip, ...extra }, T).catch((e) => { if (e.status !== 402) throw e; });
  const acesso = async (n) => {
    const dados = { email: `c${n}@b.com`, senha: "senha-forte-1", dispositivo: D(100 + n) };
    const e = await entrarConta(env, dados, T).catch((x) => { if (x.status !== 402) throw x; return entrarConta(env, { ...dados, origem: "site" }, T); }); // bloqueado no app: entra pela página do site para assinar
    return (await chamarId(env, "GET", "/id/licenca", null, e.token)).acesso;
  };
  await cad(1); await cad(2); await cad(3); // casa, hotel ou 4G: várias pessoas na mesma rede têm teste
  assert.equal(await acesso(1), true);
  assert.equal(await acesso(2), true);
  assert.equal(await acesso(3), true);
  for (let n = 10; n < 10 + 23; n++) await cad(n); // até o limite anti-robô
  await cad(60); // além do limite da rede
  assert.equal(await acesso(60), false);
  await cad(4, {}, "200.9.9.9"); // outra rede
  assert.equal(await acesso(4), true);
  // fora da janela
  env.TESTE_GRATIS_ATE = String(T - 1000);
  await cad(5, {}, "200.7.7.7");
  assert.equal(await acesso(5), false);
  // IP vazio (sem cabeçalho) não derruba o teste de quem tem janela aberta
  env.TESTE_GRATIS_ATE = String(T + 86_400_000);
  await cad(6, {}, "");
  assert.equal(await acesso(6), true);
});

test("limites por aplicativo: Mayvis AI, Vlop Clean e RoyalHub contam separados; o Vixial não tem limite", async () => {
  const env = ENV();
  await conta(env);
  // cada login acontece 10 minutos depois do anterior, para não bater no limite de uso simultâneo
  const logar = (n, app) => entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(n), app }, T0 + n * 600_000);
  for (const n of [11, 12, 13]) await logar(n, "vindex"); // 3 aparelhos no Vlop Clean não ocupam vaga da Mayvis AI (que já tem o aparelho 1)
  assert.equal((await erro(logar(14, "vindex"))).codigo, "limite_dispositivos");
  await logar(2, "venus");
  await logar(3, "venus");
  assert.equal((await erro(logar(4, "venus"))).codigo, "limite_dispositivos");
  await logar(21, "vortex"); // o RoyalHub tem a sua própria lista
  for (const n of [31, 32, 33, 34, 35]) await logar(n, "velox"); // Vixial: sem limite nenhum
  assert.equal((await erro(logar(1, "windows-xyz"))).codigo, "app_invalido");
});

test("limite de uso simultâneo vale por aplicativo", async () => {
  const env = ENV();
  await conta(env);
  const logar = (n, app, extra = {}) => entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(n), app, ...extra }, T0 + 10);
  await logar(1, "venus"); // já existia (cadastro) — reentra no mesmo aparelho
  await logar(2, "venus");
  assert.equal((await erro(logar(3, "venus"))).codigo, "limite_simultaneo");
  // Vlop Clean tem as suas 2 vagas livres, apesar de a Mayvis AI estar cheia
  await logar(3, "vindex");
  await logar(4, "vindex");
  assert.equal((await erro(logar(5, "vindex"))).codigo, "limite_simultaneo");
});

test("sync aceita as chaves do Vixial com hífen (tema e senhas)", async () => {
  const { CHAVES_SYNC } = await import("../src/id/conta.js");
  assert.ok(CHAVES_SYNC.has("velox-tema") && CHAVES_SYNC.has("velox-senhas") && CHAVES_SYNC.has("velox-abas"));
  assert.match("/id/sync/velox-senhas", /^\/id\/sync\/([a-z-]{3,20})$/);
});

test("sync aceita os modos do Marvin (marvin-modos)", async () => {
  const env = ENV();
  const a = await conta(env);
  const ctx = await validarSessao(env, req(a.token), { agora: T0 + 1000 });
  const modos = { versao: 1, modos: [{ id: "gamer", nome: "Gamer", gatilhos: ["modo gamer"], musica: "", apps: ["Vortex"], pergunta: "Que jogo vamos jogar hoje?", aoVivo: false }] };
  assert.equal((await gravarSync(env, ctx, "marvin-modos", modos, 0, T0 + 1000)).versao, 1);
  assert.match("/id/sync/marvin-modos", /^\/id\/sync\/([a-z-]{3,20})$/);
  assert.equal((await lerSync(env, ctx, 0)).docs[0].valor.modos[0].nome, "Gamer");
});

test("sync aceita a memória do Marvin (marvin-memoria), também sem plano", async () => {
  const env = ENV();
  const a = await conta(env);
  const ctx = await validarSessao(env, req(a.token), { agora: T0 + 1000 });
  const memoria = { tratamento: "Toni", cidade: "Canoas", fatos: [{ texto: "gosta de rock gaúcho", quando: T0 }] };
  assert.equal((await gravarSync(env, ctx, "marvin-memoria", memoria, 0, T0 + 1000)).versao, 1);
  assert.match("/id/sync/marvin-memoria", /^\/id\/sync\/([a-z-]{3,20})$/);
  assert.equal((await lerSync(env, ctx, 0)).docs[0].valor.tratamento, "Toni");
});

// ---------------------------------------------------------------- recuperação por senha de 6 números e pergunta secreta
const REC = { pin: "482915", pinConfirma: "482915", pergunta: "Qual era o nome do meu primeiro cachorro?", resposta: "Rex Júnior", respostaConfirma: "rex junior" };
const post = async (env, caminho, corpo, ip = "1.1.1.1") => {
  const q = new Request("https://v.test" + caminho, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify(corpo) });
  const r = await tratarId(q, env, new URL(q.url), new URL(q.url).pathname);
  return { status: r.status, ...(await r.json()) };
};

test("cadastro pelas rotas: sem a recuperação (apps novos) é recusado; com ela, cria a conta", async () => {
  const env = ENV();
  const base = { email: "novo@exemplo.com", senha: "senha-forte-1", nome: "Novo", dispositivo: disp(1), app: "vyntem" };
  assert.equal((await post(env, "/id/cadastrar", base)).codigo, "recuperacao_obrigatoria");
  assert.equal((await post(env, "/id/cadastrar", { ...base, recuperacao: { ...REC, pinConfirma: "111111" } })).codigo, "pin_diferente");
  assert.equal((await post(env, "/id/cadastrar", { ...base, recuperacao: { ...REC, pin: "123456", pinConfirma: "123456" } })).codigo, "pin_fraco");
  assert.equal((await post(env, "/id/cadastrar", { ...base, recuperacao: { ...REC, pin: "12345", pinConfirma: "12345" } })).codigo, "pin_invalido");
  assert.equal((await post(env, "/id/cadastrar", { ...base, recuperacao: { ...REC, respostaConfirma: "outra" } })).codigo, "resposta_diferente");
  assert.equal((await post(env, "/id/cadastrar", { ...base, recuperacao: { ...REC, pergunta: "curta" } })).codigo, "pergunta_invalida");
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM usuarios").first()).n, 0); // nada foi criado nas recusas
  assert.equal((await post(env, "/id/cadastrar", { ...base, recuperacao: REC })).status, 201);
  const u = await env.DB.prepare("SELECT rec_pin_hash, rec_resp_hash, rec_pergunta FROM usuarios").first();
  assert.ok(u.rec_pin_hash && u.rec_resp_hash && !u.rec_pin_hash.includes("482915")); // só hashes
  assert.equal(u.rec_pergunta, REC.pergunta);
});

test("recuperar a senha pela senha de 6 números ou pela resposta secreta", async () => {
  const env = ENV();
  const base = { email: "rec@exemplo.com", senha: "senha-antiga-1", nome: "Rec", dispositivo: disp(1), app: "vyntem" };
  assert.equal((await post(env, "/id/cadastrar", { ...base, recuperacao: REC })).status, 201);
  const p = await post(env, "/id/recuperar/pergunta", { email: "rec@exemplo.com" });
  assert.deepEqual([p.existe, p.configurada, p.pergunta], [true, true, REC.pergunta]);
  assert.equal((await post(env, "/id/recuperar/pergunta", { email: "ninguem@exemplo.com" })).existe, false);
  // errado: recusa
  assert.equal((await post(env, "/id/recuperar/segredo", { email: "rec@exemplo.com", metodo: "pin", valor: "000111", novaSenha: "senha-nova-123" })).codigo, "segredo_errado");
  // certo: pela pergunta (sem acento e maiúscula tanto faz) e a senha nova entra
  assert.equal((await post(env, "/id/recuperar/segredo", { email: "rec@exemplo.com", metodo: "pergunta", valor: "REX JUNIOR!", novaSenha: "senha-nova-123" })).ok, true);
  assert.equal((await post(env, "/id/entrar", { email: "rec@exemplo.com", senha: "senha-nova-123", dispositivo: disp(2), app: "vyntem" })).status, 200);
  assert.equal((await post(env, "/id/entrar", { email: "rec@exemplo.com", senha: "senha-antiga-1", dispositivo: disp(2), app: "vyntem" })).status, 401);
  // e pela senha de 6 números
  assert.equal((await post(env, "/id/recuperar/segredo", { email: "rec@exemplo.com", metodo: "pin", valor: "482915", novaSenha: "outra-senha-456" })).ok, true);
});

test("recuperação por segredo: poucas tentativas por e-mail (não dá para adivinhar os 6 números)", async () => {
  const env = ENV();
  await post(env, "/id/cadastrar", { email: "forca@exemplo.com", senha: "senha-forte-1", nome: "F", dispositivo: disp(1), app: "vyntem", recuperacao: REC });
  for (let i = 0; i < 5; i++) assert.equal((await post(env, "/id/recuperar/segredo", { email: "forca@exemplo.com", metodo: "pin", valor: `00000${i}`, novaSenha: "senha-nova-123" }, `9.9.9.${i}`)).codigo, "segredo_errado");
  // na 6ª, mesmo acertando, está bloqueado por um tempo
  assert.equal((await post(env, "/id/recuperar/segredo", { email: "forca@exemplo.com", metodo: "pin", valor: "482915", novaSenha: "senha-nova-123" }, "9.9.9.9")).codigo, "muitas_tentativas");
});

test("conta antiga define a recuperação logada (pede a senha atual)", async () => {
  const env = ENV();
  const r = await conta(env); // cadastrada sem recuperação (conta antiga)
  const q = (corpo, metodo = "PUT") => tratarId(new Request("https://v.test/id/recuperacao", { method: metodo, headers: { authorization: `Bearer ${r.token}`, "content-type": "application/json" }, body: metodo === "GET" ? undefined : JSON.stringify(corpo) }), env, new URL("https://v.test/id/recuperacao"), "/id/recuperacao").then(async (x) => ({ status: x.status, ...(await x.json()) }));
  assert.equal((await q(null, "GET")).configurada, false);
  assert.equal((await q({ ...REC, senhaAtual: "errada-123456" })).codigo, "credenciais");
  assert.equal((await q({ ...REC, senhaAtual: "senha-forte-1" })).ok, true);
  assert.equal((await q(null, "GET")).configurada, true);
});

test("Vlop Clean antigo (sem app) cai em vindex pelo identificador; reinstalação do mesmo celular não vira aparelho a mais", async () => {
  const env = ENV();
  await cadastrar(env, { email: "a@exemplo.com", senha: "senha-forte-1", nome: "A", dispositivo: { id: "vindex-android-abc12345", nome: "Celular (Vlop Clean)", plataforma: "android" } , recuperacao: REC });
  assert.equal((await env.DB.prepare("SELECT app FROM dispositivos").first()).app, "vindex");
  const cel = (id) => ({ id, nome: "moto g75 5G", plataforma: "android" });
  await entrar(env, { email: "a@exemplo.com", senha: "senha-forte-1", dispositivo: cel("aaaaaaaa1"), app: "venus" });
  await env.DB.prepare("UPDATE sessoes SET ultimo_ping = ?").bind(Date.now() - 3_600_000).run(); // a instalação antiga está parada
  await entrar(env, { email: "a@exemplo.com", senha: "senha-forte-1", dispositivo: cel("bbbbbbbb2"), app: "venus" }); // reinstalou: novo id, mesmo modelo
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM dispositivos WHERE app = 'venus'").first();
  assert.equal(n.n, 1);
});

test("Vetorial ID: o V-Space (vspace) cria conta e entra, sem limite de aparelhos", async () => {
  const env = ENV();
  const base = { email: "vspace@exemplo.com", senha: "senha-forte-1", nome: "VS", dispositivo: disp(1), app: "vspace", recuperacao: REC };
  assert.equal((await post(env, "/id/cadastrar", base)).status, 201);
  assert.equal((await post(env, "/id/entrar", { email: base.email, senha: base.senha, dispositivo: disp(2), app: "vspace" })).status, 200);
  assert.equal((await post(env, "/id/entrar", { email: base.email, senha: base.senha, dispositivo: disp(3), app: "vspace" })).status, 200);
  assert.equal((await post(env, "/id/entrar", { email: base.email, senha: base.senha, dispositivo: disp(4), app: "vspace" })).status, 200);
  assert.equal((await post(env, "/id/entrar", { email: base.email, senha: base.senha, dispositivo: disp(5), app: "vspace" })).status, 200);
});

test("/id/github: o token do GitHub do servidor nunca sai, nem para o administrador", async () => {
  const env = { ...ENV(), GITHUB_TOKEN: "github_pat_de_teste_0123456789", ADMIN_EMAIL: "dono@vetorial.test" };
  const get = (t, e = env) => tratarId(req(t, "https://v.test/id/github", { method: "GET" }), e, new URL("https://v.test/id/github"), "/id/github");
  const comum = await cadastrar(env, { email: "gente@exemplo.com", senha: "senha-forte-1", nome: "Gente", dispositivo: disp(1, "windows"), app: "vynx" });
  const negado = await get(comum.token);
  assert.equal(negado.status, 403);
  assert.ok(!JSON.stringify(await negado.json()).includes("github_pat"));
  const dono = await cadastrar(env, { email: "dono@vetorial.test", senha: "senha-forte-1", nome: "Dono", dispositivo: disp(2, "windows"), app: "vynx" });
  const r = await get(dono.token);
  const texto = await r.text();
  assert.equal(r.status, 410, "o administrador também não recebe o token");
  assert.ok(!texto.includes("github_pat"), "o valor do token não aparece na resposta");
  assert.match(texto, /github_desligado/);
  assert.equal((await get(dono.token, { ...env, GITHUB_TOKEN: "" })).status, 410);
});

test("tentar senhas em muitos e-mails diferentes pela mesma rede é barrado (limite por IP)", async () => {
  const env = ENV();
  await conta(env);
  // cada e-mail erra pouco (não bate no limite por e-mail), mas a rede é a mesma
  for (let i = 0; i < 40; i++) assert.equal((await erro(entrar(env, { email: `alvo${i}@exemplo.com`, senha: "chute-chute-1", dispositivo: disp(1), ip: "7.7.7.7" }, T0 + i))).codigo, "credenciais");
  assert.equal((await erro(entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(1), ip: "7.7.7.7" }, T0 + 100))).codigo, "muitas_tentativas");
  // outra rede não é afetada, e quem acerta não conta como falha
  const ok = await entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(1), ip: "8.8.8.8" }, T0 + 101);
  assert.ok(ok.token);
  // depois de 15 minutos a rede volta a poder tentar
  assert.ok((await entrar(env, { email: "toni@exemplo.com", senha: "senha-forte-1", dispositivo: disp(1), ip: "7.7.7.7" }, T0 + 16 * 60_000)).token);
});

test("quem estava conectado no APK é desconectado; no navegador continua", async () => {
  const env = ENV();
  const a = await conta(env);
  const r = (ua) => req(a.token, undefined, { headers: { "user-agent": ua } });
  assert.ok(await validarSessao(env, r("Mozilla/5.0 (Linux; Android 16)"), { agora: T0 + 1000 }));
  const e = await erro(validarSessao(env, r("Dalvik/2.1.0 (Linux; U; Android 16)"), { agora: T0 + 2000 }));
  assert.equal(e.codigo, "sessao_encerrada");
  assert.equal(e.dados.motivo, "apk_encerrado");
  assert.equal((await erro(validarSessao(env, r("Dalvik/2.1.0"), { agora: T0 + 3000 }))).dados.motivo, "apk_encerrado");
});

test("cadastro soma 1 no funil pela origem; o app, que não manda canal, conta como app", async () => {
  const env = mundo2();
  assert.equal((await chamarId(env, "POST", "/id/cadastrar", { email: "f1@b.com", senha: "senha-forte-1", dispositivo: D(11), origem: "site", canal: "instagram" })).status, 201);
  assert.equal((await chamarId(env, "POST", "/id/cadastrar", { email: "f2@b.com", senha: "senha-forte-1", dispositivo: D(12) })).status, 201);
  assert.equal((await chamarId(env, "POST", "/id/cadastrar", { email: "f3@b.com", senha: "senha-forte-1", dispositivo: D(13), origem: "site", canal: "<b>" })).status, 201);
  const linhas = env.DB._db.prepare("SELECT etapa, origem, total FROM funil_diario ORDER BY origem").all().map((x) => ({ ...x }));
  assert.deepEqual(linhas, [{ etapa: "cadastro", origem: "app", total: 1 }, { etapa: "cadastro", origem: "instagram", total: 1 }, { etapa: "cadastro", origem: "outro", total: 1 }]);
});
