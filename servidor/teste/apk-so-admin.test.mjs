import test from "node:test";
import assert from "node:assert/strict";
import { barrarApk, pedidoDoApk, AVISO_APK } from "../src/id/conta.js";

const req = (ua) => new Request("https://v.test/id/entrar", { headers: { "user-agent": ua } });
const APK = req("Dalvik/2.1.0 (Linux; U; Android 16)");
const NAVEGADOR = req("Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile");

test("APK da Mayvis AI: só o administrador entra", () => {
  assert.throws(() => barrarApk({}, APK, { email: "loja@exemplo.com" }), (e) => e.codigo === "apk_encerrado" && e.message === AVISO_APK && e.dados.web.endsWith("/app/"));
  assert.doesNotThrow(() => barrarApk({}, APK, { email: " VetorialTech.dev@gmail.com " }));
});
test("web no celular e outros apps da suíte continuam entrando", () => {
  assert.equal(pedidoDoApk(NAVEGADOR), false);
  assert.doesNotThrow(() => barrarApk({}, NAVEGADOR, { email: "loja@exemplo.com" }));
  for (const app of ["vindex", "vortex", "vyntem", "voxix"]) assert.doesNotThrow(() => barrarApk({}, APK, { email: "loja@exemplo.com", app }));
});
