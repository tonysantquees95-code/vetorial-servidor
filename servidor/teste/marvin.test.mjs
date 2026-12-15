import test from "node:test";
import assert from "node:assert/strict";
import { appConhecido, escolherVersao } from "../src/atualizacao.js";
import { ehAtalho, responderAtalho } from "../src/atalhos.js";
import { REPOS_PERMITIDOS } from "../src/ci/assinatura.js";
import { appDeLogin, APPS_COM_LIMITE } from "../src/id/conta.js";
import { APPS } from "../src/feedback/dados.js";
import { PROJETOS } from "../src/dev/github.js";

test("Marvin: login, atualização, atalho, assinatura, Painel Dev e feedback", async () => {
  assert.equal(appDeLogin("marvin"), "marvin");
  assert.ok(!APPS_COM_LIMITE.has("marvin"), "mordomo pessoal: sem limite de aparelhos");
  const cfg = appConhecido("marvin-android");
  assert.ok(cfg && !cfg.publico, "repositório privado: link assinado pelo servidor");
  const v = escolherVersao([
    { tag_name: "android-1.3", assets: [{ name: "Marvin.apk" }] },
    { tag_name: "android-1.4", assets: [{ name: "outro.apk" }] },
    { tag_name: "1.9", assets: [{ name: "Marvin.apk" }] },
  ], "marvin-android");
  assert.equal(v.numero, 3);
  assert.ok(ehAtalho("/marvin") && ehAtalho("/marvin/android"));
  for (const so of ["linux", "windows"]) {
    const c = appConhecido(`marvin-${so}`);
    assert.ok(c && !c.publico, "PC também sai assinado");
    assert.ok(ehAtalho(`/marvin/${so}`));
    const rr = responderAtalho(new URL(`https://x.test/marvin/${so}`), `/marvin/${so}`);
    assert.equal(rr.headers.get("location"), `https://x.test/atualizacao?app=marvin-${so}&baixar=1`);
  }
  const pc = [{ tag_name: "pc-1.7", assets: [{ name: "Marvin.deb" }, { name: "MarvinSetup.exe" }] }, { tag_name: "android-1.9", assets: [{ name: "Marvin.apk" }] }];
  assert.equal(escolherVersao(pc, "marvin-linux").numero, 7);
  assert.equal(escolherVersao(pc, "marvin-windows").numero, 7);
  assert.equal(escolherVersao(pc, "marvin-android").numero, 9);
  const r = responderAtalho(new URL("https://x.test/marvin/android"), "/marvin/android");
  assert.equal(r.headers.get("location"), "https://x.test/atualizacao?app=marvin-android&baixar=1");
  const pagina = await responderAtalho(new URL("https://x.test/marvin"), "/marvin").text();
  assert.match(pagina, /x\.test\/marvin\/android/);
  assert.ok(REPOS_PERMITIDOS.includes("tonysantquees95-code/marvin"));
  assert.equal(APPS.marvin, "Marvin");
  const p = PROJETOS.find((x) => x.id === "marvin");
  assert.equal(p.repo, "tonysantquees95-code/marvin");
  assert.deepEqual(p.apks.map((a) => a.app), ["marvin-android", "marvin-windows", "marvin-linux"]);
});
