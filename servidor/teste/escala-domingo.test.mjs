// Escala Inteligente: domingo de folga (1 por mês ou intercalado), rodando o motor do site sem navegador.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const ler = (f) => readFileSync(new URL("../../site/escala/" + f, import.meta.url), "utf8");
function motor() {
  const sandbox = { document: { addEventListener() {}, querySelector: () => null }, window: { innerWidth: 400 }, salvarNoServidor() {}, tourMarcar() {} };
  vm.createContext(sandbox);
  vm.runInContext(ler("app.js") + ler("ajustes.js"), sandbox);
  return (codigo) => vm.runInContext(codigo, sandbox);
}
/* escala anterior de 16/11 a 15/12: todos em branco (trabalhou), menos os domingos pedidos */
function montar(extra = "true") {
  const run = motor();
  run(`S=vazio();S.cfg.corte=16;S.cfg.domExtra=${extra};S.old=['2026-11-16','2026-12-15'];periodo();
  const turnos=['M','M','M','M','M','T','T','T','T','T','N','N','N','N','N'];
  S.emps=turnos.map((g,i)=>({id:'p'+i,name:'P'+i,g,hs:[{g,t:S.cfg.time[g][0]}],dom:i%2?'alt':'mes',start:'2026-12-16',end:null}));
  for(const e of S.emps)S.hist[e.name]={g:e.g,c:OLD.map(d=>d==='2026-12-13'&&e.id==='p1'?'X':'')};
  refazerPeriodos();`);
  return run;
}
const DOMINGOS = ["2026-12-20", "2026-12-27", "2027-01-03", "2027-01-10"];
const pessoas = (run) => JSON.parse(run("JSON.stringify(S.emps.map(e=>({id:e.id,dom:e.dom,plan:S.plan[e.id]})))"));
const folga = (c) => c.c === "X";
const semana = (plan, seg) => Array.from({ length: 7 }, (_, i) => plan[new Date(Date.parse(seg + "T12:00:00Z") + i * 864e5).toISOString().slice(0, 10)]).filter(folga).length;

test("1 por mês: um domingo só; intercalado: domingo sim, domingo não", () => {
  for (const p of pessoas(montar())) {
    const d = DOMINGOS.map((x) => folga(p.plan[x]));
    if (p.dom === "mes") assert.equal(d.filter(Boolean).length, 1, `${p.id} ${d}`);
    else for (let i = 1; i < d.length; i++) assert.notEqual(d[i], d[i - 1], `${p.id} ${d}`);
  }
});
test("o intercalado continua da escala anterior", () => {
  const todos = pessoas(montar());
  assert.equal(folga(todos[1].plan["2026-12-20"]), false, "folgou dia 13: trabalha dia 20");
  assert.equal(folga(todos[3].plan["2026-12-20"]), true, "trabalhou dia 13: folga dia 20");
});
test("domingo a mais dá 3 folgas na semana; contando como folga ficam 2", () => {
  for (const [extra, comDomingo] of [["true", 3], ["false", 2]]) {
    for (const p of pessoas(montar(extra))) {
      for (const seg of ["2026-12-21", "2026-12-28", "2027-01-04"]) {
        const dom = new Date(Date.parse(seg + "T12:00:00Z") + 6 * 864e5).toISOString().slice(0, 10);
        assert.equal(semana(p.plan, seg), folga(p.plan[dom]) ? comDomingo : 2, `${extra} ${p.id} ${seg}`);
      }
    }
  }
});
test("tirar férias devolve o domingo; trabalhar dois seguidos vira problema; domingo de direito não é chamado", () => {
  const run = montar();
  run("marcar(['p3'],'FE','2026-12-16','2027-01-15','');marcar(['p3'],'W','2026-12-16','2027-01-15','')");
  const p = pessoas(run)[3];
  const d = DOMINGOS.map((x) => folga(p.plan[x]));
  for (let i = 1; i < d.length; i++) assert.notEqual(d[i], d[i - 1], String(d));
  run("S.plan.p3['2026-12-27']={c:'W',man:'x'};S.plan.p3['2026-12-20']={c:'W',man:'x'}");
  assert.match(run("alerts().map(a=>a.t).join('|')"), /P3: domingo intercalado quebrado/);
  const chamados = run("(()=>{const quem=S.emps.find(e=>S.plan[e.id]['2027-01-03'].rd&&S.plan[e.id]['2027-01-03'].c==='X');const fora=S.emps.find(e=>e!==quem&&e.g===quem.g);return sugestoes(fora,'2027-01-03',quem.g).some(o=>o.muda[0][0]===quem.id)})()");
  assert.equal(chamados, false);
});
