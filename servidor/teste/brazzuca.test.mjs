import test from "node:test";
import assert from "node:assert/strict";
import { appConhecido, escolherVersao } from "../src/atualizacao.js";
import { ehAtalho, responderAtalho } from "../src/atalhos.js";
import { REPOS_PERMITIDOS } from "../src/ci/assinatura.js";
import { appDeLogin, APPS_COM_LIMITE } from "../src/id/conta.js";
import { APPS } from "../src/feedback/dados.js";

test("Brazzuca: atualização, atalho, assinatura, login e feedback", () => {
  assert.ok(appConhecido("brazzuca-android").publico);
  const v = escolherVersao([{ tag_name: "1.2", assets: [{ name: "Brazzuca.apk" }] }, { tag_name: "1.3", assets: [{ name: "outro.apk" }] }], "brazzuca-android");
  assert.equal(v.numero, 2);
  assert.ok(ehAtalho("/brazzuca/android"));
  assert.ok(!ehAtalho("/brazzuca"), "/brazzuca é a versão web (arquivos do site)");
  const r = responderAtalho(new URL("https://x.test/brazzuca/android"), "/brazzuca/android");
  assert.equal(r.headers.get("location"), "https://x.test/atualizacao?app=brazzuca-android&baixar=1");
  assert.ok(REPOS_PERMITIDOS.includes("tonysantquees95-code/brazzuca"));
  assert.equal(appDeLogin("brazzuca"), "brazzuca");
  assert.ok(!APPS_COM_LIMITE.has("brazzuca"), "grátis: sem limite de aparelhos");
  assert.equal(APPS.brazzuca, "Brazzuca");
});
