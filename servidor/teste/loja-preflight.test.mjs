import test from "node:test";
import assert from "node:assert/strict";
import { tratarLoja } from "../src/loja/rotas.js";

test("rotas da loja respondem à pré-checagem do app do computador, sem pedir login", async () => {
  for (const c of ["/loja/vitrine", "/canais", "/marketing/fila", "/bi/auditoria"]) {
    const url = new URL("https://x.test" + c);
    const r = await tratarLoja(new Request(url, { method: "OPTIONS", headers: { origin: "app://venus" } }), {}, {}, url, c);
    assert.equal(r.status, 204, c);
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
    assert.match(r.headers.get("access-control-allow-headers"), /x-loja/);
    assert.match(r.headers.get("access-control-allow-methods"), /PUT.*DELETE/);
  }
});
