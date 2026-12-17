// Escala Inteligente: depois de muitos dias sem folga na escala anterior, a folga não pode cair toda no mesmo dia.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const ler = (f) => readFileSync(new URL("../../site/escala/" + f, import.meta.url), "utf8");
test("escala anterior sem nenhuma folga não deixa turno sem ninguém", () => {
  for (const n of [6, 10, 15]) {
    const sb = { document: { addEventListener() {}, querySelector: () => null }, window: { innerWidth: 400 }, salvarNoServidor() {}, tourMarcar() {} };
    vm.createContext(sb);
    vm.runInContext(ler("app.js") + ler("ajustes.js"), sb);
    const vazios = vm.runInContext(`S=vazio();S.cfg.corte=16;S.old=['2026-11-16','2026-12-15'];periodo();
      S.emps=Array.from({length:${n}},(_,i)=>{const g=['M','T','N'][i%3];return{id:'p'+i,name:'P'+i,g,hs:[{g,t:S.cfg.time[g][0]}],start:'2026-12-16',end:null}});
      for(const e of S.emps)S.hist[e.name]={g:e.g,c:OLD.map(()=>'')};refazerPeriodos();
      alerts().filter(a=>/ningu/i.test(a.t)).length`, sb);
    assert.equal(vazios, 0, `${n} pessoas`);
  }
});
