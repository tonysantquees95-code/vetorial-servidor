import test from "node:test";
import assert from "node:assert/strict";
import { ehAtalho, responderAtalho } from "../src/atalhos.js";
import { APPS } from "../src/feedback/dados.js";
import { PROJETOS } from "../src/dev/github.js";

test("Vetorial One: atalho, Painel Dev e feedback (app web, sem instalador)", () => {
  assert.ok(ehAtalho("/one"));
  assert.ok(!ehAtalho("/one/android"), "não existe APK do One");
  const r = responderAtalho(new URL("https://x.test/one"), "/one");
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), "https://tonysantquees95-code.github.io/vetorial-one/");
  assert.equal(APPS.one, "Vetorial One");
  const p = PROJETOS.find((x) => x.id === "one");
  assert.equal(p.repo, "tonysantquees95-code/vetorial-one");
  assert.deepEqual(p.apks, [], "app web: nada para baixar no Painel Dev, só abrir");
  assert.ok(!p.arquivado);
});
