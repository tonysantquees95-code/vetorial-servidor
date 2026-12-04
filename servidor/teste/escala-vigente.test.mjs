// Escala Inteligente: importar a escala que está valendo e casa em branco no horário principal.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const ler = (f) => readFileSync(new URL("../../site/escala/" + f, import.meta.url), "utf8");
function montar() {
  const sandbox = { document: { addEventListener() {}, querySelector: () => null }, window: { innerWidth: 400 }, salvarNoServidor() {}, tourMarcar() {} };
  vm.createContext(sandbox);
  vm.runInContext(ler("app.js") + ler("ajustes.js"), sandbox);
  const run = (c) => JSON.parse(vm.runInContext(`JSON.stringify(${c}) ?? "null"`, sandbox));
  vm.runInContext(`S=vazio();S.cfg.corte=16;
    var dd=range('2026-11-16','2026-12-15');
    var gente=[['Ana','M'],['Bia','M'],['Caio','T'],['Davi','T']].map(([name,g])=>({name,g,c:dd.map(()=>'')}));
    gente[0].c[2]='X';gente[0].c[3]='15';gente[1].c.fill('FE',20);
    S.emps=gente.map((p,i)=>({id:'p'+i,name:p.name,g:p.g,hs:[{g:p.g,t:S.cfg.time[p.g][0]}],start:'2026-11-16',end:null}));
    var aviso=usarVigente(dd,gente,'2026-12-04');`, sandbox);
  return run;
}

test("a escala vigente entra como veio, no mês em andamento", () => {
  const r = montar();
  assert.deepEqual(r("[P0,P1]"), ["2026-11-16", "2026-12-15"]);
  assert.equal(r("S.plan.p0['2026-11-18'].c"), "X");
  assert.deepEqual(r("horario(S.emps[0],S.plan.p0['2026-11-19'])[0]"), "15:00");
  assert.equal(r("Object.values(S.plan.p2).every(c=>c.c==='W')"), true, "nada é refeito");
});
test("férias que passam do fim continuam por 30 dias e os erros são apontados", () => {
  const r = montar();
  assert.equal(r("S.aus[0].ate"), "2027-01-04");
  assert.match(r("aviso"), /problema/);
  assert.equal(r("marcasDeErro().casas.size>0"), true, "mais de 6 dias seguidos");
});
test("casa em branco no horário principal; só aparece o que muda", () => {
  const r = montar();
  assert.equal(r("label(S.emps[0],{c:'W'})"), "");
  assert.equal(r("label(S.emps[0],S.plan.p0['2026-11-19'])"), "15");
  assert.equal(r("label(S.emps[0],{c:'W',x:60})"), "+");
  assert.equal(r("label(S.emps[0],{c:'X'})"), "X");
});

test("escala que ainda vai começar (16/12 a 15/01) entra inteira, nas datas dela", () => {
  const r = montar();
  r(`(S=vazio(),S.cfg.corte=16,gente=[{name:'Ana',g:'M',c:range('2026-12-16','2027-01-15').map((d,i)=>i===9?'X':'')}],
    S.emps=[{id:'p0',name:'Ana',g:'M',hs:[{g:'M',t:S.cfg.time.M[0]}],start:'2026-12-16',end:null}],
    usarVigente(range('2026-12-16','2027-01-15'),gente,'2026-12-04'))`);
  assert.deepEqual(r("[P0,P1]"), ["2026-12-16", "2027-01-15"]);
  assert.equal(r("S.plan.p0['2026-12-25'].c"), "X");
  assert.equal(r("Object.keys(S.plan.p0).length"), 31);
});
