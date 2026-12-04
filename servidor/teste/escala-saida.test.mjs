// Escala Inteligente: saída calculada sozinha ou digitada pelo coordenador.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const ler = (f) => readFileSync(new URL("../../site/escala/" + f, import.meta.url), "utf8");
function motor() {
  const sandbox = { document: { addEventListener() {}, querySelector: () => null }, window: { innerWidth: 400 }, salvarNoServidor() {}, tourMarcar() {} };
  vm.createContext(sandbox);
  vm.runInContext(ler("app.js") + ler("ajustes.js"), sandbox);
  vm.runInContext("S=vazio();P0='2026-12-16';var e={id:'a',name:'A',g:'M',hs:[{g:'M',t:'07:00'}]};", sandbox);
  return (c) => JSON.parse(vm.runInContext(`JSON.stringify(${c})`, sandbox));
}

test("sem ajuste, a saída é a calculada", () => {
  assert.deepEqual(motor()("horario(e,{c:'W'})"), ["07:00", 564]);
});
test("saída digitada na pessoa vale em todos os dias e a hora extra soma", () => {
  const r = motor();
  r("e.hs[0].f='15:00'");
  assert.deepEqual(r("horario(e,{c:'W'})"), ["07:00", 480]);
  assert.deepEqual(r("horario(e,{c:'W',x:60})"), ["07:00", 540]);
});
test("saída digitada no dia vale sobre tudo, inclusive passando da meia-noite", () => {
  const r = motor();
  r("e.hs[0].f='15:00'");
  assert.deepEqual(r("horario(e,{c:'W',f:'13:30'})"), ["07:00", 390]);
  assert.deepEqual(r("horario(e,{c:'W',s:'N',h:'23:00',f:'08:10'})"), ["23:00", 550]);
  assert.equal(r("casa(e,'W','M','07:00',0,'ajuste','13:30')").f, "13:30");
});
