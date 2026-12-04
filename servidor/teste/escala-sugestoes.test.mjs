// Escala Inteligente: "Sugerir ajustes" resolve sem criar outro problema e sem tocar no que é da pessoa.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const ler = (f) => readFileSync(new URL("../../site/escala/" + f, import.meta.url), "utf8");
function montar(extra = "true") {
  const s = { document: { addEventListener() {}, querySelector: () => null }, window: { innerWidth: 400 }, salvarNoServidor() {}, tourMarcar() {}, setTimeout };
  vm.createContext(s);
  vm.runInContext(ler("app.js") + ler("ajustes.js") + ler("sugerir.js") + ";render=()=>{}", s);
  const run = (c) => vm.runInContext(c, s);
  run(`S=vazio();S.cfg.corte=16;S.cfg.domExtra=${extra};S.old=['2026-12-15','2026-12-15'];periodo();
  const turnos=['M','M','M','M','T','T','T','T','N','N','N','N'];
  S.emps=turnos.map((g,i)=>({id:'p'+i,name:'P'+i,g,hs:i%4?[{g,t:S.cfg.time[g][0]}]:[{g,t:S.cfg.time[g][0]},{g:g==='M'?'T':'M',t:'11:00'}],dom:i%3?'mes':'alt',start:'2026-12-16',end:null}));
  refazerPeriodos();
  /* estraga a escala: folgas amontoadas num dia e um domingo tirado */
  for(const id of ['p1','p2','p3']){const r=S.plan[id];const x=Object.keys(r).find(d=>d>'2026-12-21'&&d<'2026-12-27'&&r[d].c==='X'&&dow(d));r[x]={c:'W'};r['2026-12-23']={c:'X'}}
  for(const d of Object.keys(S.plan.p0))if(!dow(d))S.plan.p0[d]={c:'W'};`);
  return run;
}
const chaves = (run) => JSON.parse(run("JSON.stringify(problemas(S.plan))"));

for (const extra of ["true", "false"]) {
  test(`aplicar as sugestões diminui os problemas e não cria nenhum (domingo a mais: ${extra})`, () => {
    const run = montar(extra);
    run("S.plan.p5['2026-12-24']={c:'W',man:'combinado'};marcar(['p6'],'FE','2026-12-21','2026-12-27','')");
    const antes = chaves(run);
    const q = JSON.parse(run("proposta=ajustesSugeridos();JSON.stringify(proposta)"));
    assert.ok(q.lista.length > 0 && q.resolvidos > 0, JSON.stringify(q).slice(0, 300));
    const planoAntes = run("JSON.stringify(S.plan)");
    run("aplicarSugestoes()");
    const depois = chaves(run);
    for (const [k, v] of Object.entries(depois)) assert.ok(v <= (antes[k] || 0), "criou " + k);
    assert.equal(Object.keys(antes).length - Object.keys(depois).length, q.resolvidos);
    const plano = JSON.parse(run("JSON.stringify(S.plan)"));
    assert.equal(plano.p5["2026-12-24"].man, "combinado");
    assert.equal(plano.p6["2026-12-23"].c, "FE");
    for (const e of JSON.parse(run("JSON.stringify(S.emps)")))
      for (const c of Object.values(plano[e.id])) if (c.c === "W" && c.s) assert.ok(e.hs.some((h) => h.g === c.s), "turno que não é da pessoa");
    run("desfazerSugestoes()");
    assert.equal(run("JSON.stringify(S.plan)"), planoAntes);
  });
}
test("sem gente suficiente: diz que não tem solução em vez de quebrar as regras", () => {
  const run = montar();
  run("S.cfg.min.M=9");
  const q = JSON.parse(run("JSON.stringify(ajustesSugeridos())"));
  assert.ok(q.faltaGente && q.sem.length > 0);
});
