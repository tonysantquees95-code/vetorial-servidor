import test from "node:test";
import assert from "node:assert/strict";
import { appConhecido, escolherVersao } from "../src/atualizacao.js";
import { ehAtalho, responderAtalho } from "../src/atalhos.js";
import { appDeLogin, APPS_COM_LIMITE, CHAVES_SYNC } from "../src/id/conta.js";
import { APPS } from "../src/feedback/dados.js";
import { PROJETOS } from "../src/dev/github.js";

const SAIDAS = { windows: "MudanuxSetup.exe", portatil: "MudanuxPortatil.exe", linux: "Mudanux.deb", rpm: "Mudanux.rpm", appimage: "Mudanux.AppImage" };

test("Mudanux: atualização, atalhos, página, login opcional, sincronização, feedback e Painel Dev", async () => {
  const lista = [
    { tag_name: "1.4", assets: Object.values(SAIDAS).map((name) => ({ name })) },
    { tag_name: "pc-1.9", assets: [{ name: "Mudanux.deb" }] },
    { tag_name: "1.5", assets: [{ name: "outro.deb" }] },
  ];
  for (const [so, arquivo] of Object.entries(SAIDAS)) {
    const cfg = appConhecido(`mudanux-${so}`);
    assert.ok(cfg && !cfg.publico, "repositório privado: link assinado pelo servidor");
    assert.equal(cfg.repo, "tonysantquees95-code/mudanux");
    const v = escolherVersao(lista, `mudanux-${so}`);
    assert.equal(v.numero, 4, `${so} acha a 1.4 pelo arquivo ${arquivo}`);
    assert.ok(ehAtalho(`/mudanux/${so}`));
    const r = responderAtalho(new URL(`https://x.test/mudanux/${so}`), `/mudanux/${so}`);
    assert.equal(r.headers.get("location"), `https://x.test/atualizacao?app=mudanux-${so}&baixar=1`);
  }
  assert.ok(ehAtalho("/mudanux") && ehAtalho("/Mudanux/Linux"));
  assert.ok(!ehAtalho("/mudanux/android"));
  const pagina = await responderAtalho(new URL("https://x.test/mudanux"), "/mudanux").text();
  for (const so of Object.keys(SAIDAS)) assert.match(pagina, new RegExp(`x\\.test/mudanux/${so}"`));
  assert.equal(appDeLogin("mudanux"), "mudanux");
  assert.ok(!APPS_COM_LIMITE.has("mudanux"), "app grátis: sem limite de aparelhos");
  assert.ok(CHAVES_SYNC.has("mudanux"));
  assert.equal(APPS.mudanux, "Mudanux");
  const p = PROJETOS.find((x) => x.id === "mudanux");
  assert.equal(p.repo, "tonysantquees95-code/mudanux");
  assert.deepEqual(p.apks.map((a) => a.app), Object.keys(SAIDAS).map((s) => `mudanux-${s}`));
});
