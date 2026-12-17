/* Horários de cada pessoa (até 3), jornada pela lei, ausências por período e as janelas de ajuste. */

/* ---------- jornada: o gestor informa só a entrada ---------- */
/* EC 141/2026: 5x2 e 42h a partir de 16/12/2026; 40h a partir de 16/12/2027.
   Tempo no local, com 1h de intervalo; à noite é menor por causa da hora noturna reduzida. */
const VIRADA_42='2026-12-16',VIRADA_40='2027-12-16';
const jornadaDaLei=d=>d>=VIRADA_40?{dia:540,noite:496}:d>=VIRADA_42?{dia:564,noite:520}:null;
const ehNoite=t=>hm(t)>=21*60||hm(t)<5*60;
function duracao(t,ref=P0,g){
 const q=ehNoite(t)?'noite':'dia';
 return S.cfg.jornada?.[q]||jornadaDaLei(ref)?.[q]||S.cfg.time[g||(q==='noite'?'N':'M')][1];
}
const emHoras=m=>Math.floor(m/60)+':'+String(m%60).padStart(2,'0');
const turnoDaHora=t=>{const h=hm(t)/60;return h>=4&&h<9?'M':h>=9&&h<13?'I':h>=13&&h<20?'T':'N'};

/* ---------- horários permitidos de cada pessoa ---------- */
const hsDe=e=>e.hs?.length?e.hs:[{g:e.g,t:S.cfg.time[e.g][0]}];
const entrada=(e,s=e.g)=>hsDe(e).find(h=>h.g===s)?.t||S.cfg.time[s][0];
const pode=(e,g)=>hsDe(e).some(h=>h.g===g);
/* saída: calculada sozinha, ou a que o coordenador digitou (no cadastro da pessoa ou só naquele dia) */
const ate=(t,f)=>(hm(f)-hm(t)+1440)%1440;
const saidaFixa=(e,g,t)=>hsDe(e).find(h=>h.g===g&&h.t===t)?.f||'';
function duracaoDe(e,g,t,x=0,ref=P0){
 const f=saidaFixa(e,g,t);
 return(f?ate(t,f):duracao(t,ref,g))+x;
}
/* horário que vale no dia: o digitado ou o da pessoa naquele turno, mais a hora extra; a saída do dia vale sobre tudo */
function horario(e,c,ref=P0){
 const g=c?.s||e.g,t=c?.h||entrada(e,g);
 return[t,c?.f?ate(t,c.f):duracaoDe(e,g,t,c?.x||0,ref)];
}
const faixaDe=(t,g,f)=>faixa([t,f?ate(t,f):duracao(t,P0,g)]);

/* ---------- ausências: valem por data, mesmo passando de uma escala para a outra ---------- */
const TIPOS_DE_AUSENCIA=['X','FA','AT','FE','FN','FAN','FF','AB','JE','CB'];
const ausenciaEm=(id,d)=>(S.aus||[]).findLast(a=>a.e===id&&a.de<=d&&d<=a.ate);
const celaDeAusencia=a=>({c:a.c,man:a.m||SITUACAO[a.c],aus:true});
/* tira o intervalo das ausências já marcadas, partindo ao meio quando preciso */
function recortar(id,de,ate){
 const r=[];
 for(const a of S.aus){
  if(a.e!==id||a.ate<de||a.de>ate){r.push(a);continue}
  if(a.de<de)r.push({...a,ate:add(de,-1)});
  if(a.ate>ate)r.push({...a,de:add(ate,1)});
 }
 S.aus=r;
}
function aplicarNoPlano(plan,ids,de,ate){
 for(const id of ids){const r=plan[id];if(!r)continue;
  for(const d of Object.keys(r))if(d>=de&&d<=ate){const a=ausenciaEm(id,d);if(a)r[d]=celaDeAusencia(a);else if(r[d].aus)r[d]={c:'W'}}
 }
}
/* marca (cod) ou desfaz (cod = 'W') e devolve os dias deste mês que ficaram com gente de menos */
function marcar(ids,cod,de,ate,motivo){
 const antes=[];
 for(const id of ids)for(const d of range(P0,P1)){const c=S.plan[id]?.[d];if(d>=de&&d<=ate&&c&&!isOff(c))antes.push([d,turnoDe(S.emps.find(e=>e.id===id),c),id])}
 for(const id of ids){recortar(id,de,ate);if(cod!=='W')S.aus.push({e:id,c:cod,de,ate,m:motivo||''})}
 mudou();
 for(const m of Object.values(S.months))if(m.plan!==S.plan)aplicarNoPlano(m.plan,ids,de,ate);
 aplicarNoPlano(S.plan,ids,de,ate);
 if(cod==='W')reporFolgas(ids,de,ate);
 cover(S.plan,de>P0?de:P0);
 save();
 const vistos=new Set();
 return cod==='W'?[]:antes.filter(([d,g])=>{const k=d+g;if(vistos.has(k)||g==='I'||quantos(g,d)>=S.cfg.min[g])return false;vistos.add(k);return true});
}
/* ---------- domingo de folga: 1 por mês, ou domingo sim, domingo não ---------- */
const domingoDe=e=>e.dom==='alt'?'alt':'mes';
const domingoExtra=()=>S.cfg.domExtra!==false;
const folgaDeDomingo=x=>!!x&&isOff(x)&&x.c!=='FA';
/* o que a pessoa fez num domingo: true = folgou, false = trabalhou, null = não dá para saber */
function folgouNoDomingo(e,d,plan){
 if(d<P0){
  const m=Object.values(S.months||{}).find(m=>m.plan[e.id]?.[d]);if(m)return folgaDeDomingo(m.plan[e.id][d]);
  const v=S.hist[e.name]?.c[OLD.indexOf(d)];if(v===undefined||v==='-')return null;
  return!!v&&isNaN(v)&&v!=='I'&&v!=='FA';
 }
 const x=plan[e.id]?.[d];return x?folgaDeDomingo(x):null;
}
const domingosDe=(a,b)=>range(a,b).filter(d=>dow(d)===0);
const deFolgaEm=(plan,g,d)=>S.emps.filter(x=>x.g===g&&plan[x.id]?.[d]?.c==='X').length;
/* decide os domingos que ainda estão livres (livre(d)); o que é manual ou ausência fica como está */
function domingos(plan,e,livre){
 const r=plan[e.id];if(!r)return;
 const dias=domingosDe(P0,P1).filter(d=>r[d]),solto=d=>livre(d)&&!training(e,d);
 const por=(d,folga)=>{r[d]=folga?{c:'X',rd:true,fix:true}:{c:'W',fix:true}};
 if(domingoDe(e)==='alt'){
  for(const d of dias){
   if(!solto(d))continue;
   let ant=folgouNoDomingo(e,add(d,-7),plan);
   por(d,ant===null?deFolgaEm(plan,e.g,d)<=deFolgaEm(plan,e.g,add(d,7)):!ant);
  }
  return;
 }
 const livres=dias.filter(solto);if(!livres.length)return;
 let escolhido='';
 if(!dias.some(d=>!solto(d)&&folgaDeDomingo(r[d]))){
  const todos=d=>S.emps.filter(x=>plan[x.id]?.[d]?.c==='X').length;
  escolhido=[...livres].sort((a,b)=>deFolgaEm(plan,e.g,a)-deFolgaEm(plan,e.g,b)||todos(a)-todos(b))[0];
 }
 for(const d of livres)por(d,d===escolhido);
}
/* intercalado primeiro: quem é de 1 por mês se encaixa em volta */
const ordemDeDomingo=l=>[...l].sort((a,b)=>(domingoDe(a)!=='alt')-(domingoDe(b)!=='alt'));
/* folgas da semana, sem contar o domingo quando ele é folga a mais */
const folgaDaSemana=x=>!!x&&['X','D','FF'].includes(x.c)&&!(x.rd&&domingoExtra());
function alertasDeDomingo(e){
 const out=[],dias=domingosDe(P0,P1).filter(d=>active(e,d)&&S.plan[e.id]?.[d]&&!training(e,d));
 if(domingoDe(e)==='alt'){
  const pares=dias.filter(d=>folgouNoDomingo(e,d,S.plan)===false&&folgouNoDomingo(e,add(d,-7),S.plan)===false).map(d=>`${br(add(d,-7))} e ${br(d)}`);
  if(pares.length)out.push({bad:true,t:`${e.name}: domingo intercalado quebrado, trabalha ${pares.join('; ')}`});
 }else if(dias.length>2&&!dias.some(d=>folgaDeDomingo(S.plan[e.id][d])))out.push({bad:true,t:`${e.name}: sem o domingo de folga do mês`});
 return out;
}
function proximoDomingo(e){
 const hoje=iso(new Date()),de=hoje>P0&&hoje<=P1?hoje:P0;
 return domingosDe(de,P1).find(d=>folgaDeDomingo(S.plan[e.id]?.[d]))||'';
}
const resumoDeDomingo=e=>{const p=proximoDomingo(e);return(domingoDe(e)==='alt'?'Domingo intercalado':'1 domingo por mês')+(p?' · próximo de folga '+br(p):'')};
const OPCOES_DE_DOMINGO={mes:'1 por mês',alt:'Domingo sim, domingo não'};
const campoDeDomingo=e=>`<label>Domingo de folga<select name="dom">${opts(OPCOES_DE_DOMINGO,e?domingoDe(e):'mes')}</select></label>`;
function vDomingos(){
 const gente=sorted().filter(e=>!e.end);if(!gente.length)return'';
 return`<div class="card" id="domingos"><h2>Domingo de folga</h2><p class="mut">Escolha o de cada pessoa. Depois, na aba Escala, toque em Opções e Gerar de novo.</p>
 <div class="list">${gente.map(e=>`<div><span><b>${esc(e.name)}</b><br><span class="mut">${resumoDeDomingo(e)}</span></span><span class="escolha" role="group" aria-label="Domingo de ${esc(e.name)}">${Object.entries(OPCOES_DE_DOMINGO).map(([v,t])=>`<button data-dom="${e.id}|${v}" aria-pressed="${domingoDe(e)===v}">${t}</button>`).join('')}</span></div>`).join('')}</div>
 <details><summary>Por quê?</summary><p class="mut">Em geral, a convenção coletiva garante pelo menos 1 domingo por mês. Para mulheres, a CLT (art. 386) prevê revezamento a cada 15 dias, ou seja, domingo sim, domingo não. Confira a convenção da sua categoria com o RH.</p></details></div>`;
}
function mudarDomingo(id,v){
 const e=S.emps.find(x=>x.id===id);if(!e||domingoDe(e)===v)return;
 e.dom=v;mudou();msg=`O domingo de ${e.name} mudou. Na Escala, toque em Opções e Gerar de novo para aplicar.`;render();
}

/* quem voltou de uma ausência recebe as folgas das semanas devolvidas, nos dias com mais gente */
function reporFolgas(ids,de,ate){
 for(const e of ordemDeDomingo(S.emps.filter(e=>ids.includes(e.id)))){const r=S.plan[e.id];if(!r)continue;
  domingos(S.plan,e,d=>d>=de&&d<=ate&&r[d]?.c==='W'&&!r[d].man);
  for(const d of Object.keys(r))delete r[d].fix;
  for(const w of weeks()){
   if(w.at(-1)<de||w[0]>ate)continue;
   let faltam=need(e,w)-w.filter(d=>folgaDaSemana(r[d])).length;
   const sobra=d=>quantos(e.g,d)-S.cfg.min[e.g];
   const livres=w.filter(d=>dow(d)&&r[d]?.c==='W'&&!r[d].man).sort((a,b)=>sobra(b)-sobra(a));
   for(const d of livres){if(faltam--<=0)break;r[d]={c:'X'}}
  }
 }
}
/* poucos dias: sugere quem cobre; férias longas: só avisa, para não abrir dezenas de janelas */
function depoisDeMarcar(ids,faltas){
 render();
 if(!faltas.length)return;
 if(faltas.length>5){msg=`${faltas.length} turno(s) ficaram com gente de menos. Veja os dias na aba Alertas.`;render();return}
 const lista=faltas.map(([d,g,id])=>[d,g,S.emps.find(e=>e.id===id)]);
 setTimeout(()=>sugerir(lista),0);
}
/* escala antiga que termina de férias: completa os 30 dias na escala nova */
function feriasDoHistorico(){
 const avisos=[];
 for(const e of S.emps){
  const c=S.hist[e.name]?.c;if(!c||c.at(-1)!=='FE')continue;
  let i=c.length-1;while(i>0&&c[i-1]==='FE')i--;
  if(!i)continue; /* começaram antes do período importado: não dá para saber quando acabam */
  const de=OLD[i],ate=add(de,29);
  if(ate<=OLD.at(-1)||ausenciaEm(e.id,add(OLD.at(-1),1)))continue;
  S.aus.push({e:e.id,c:'FE',de,ate,m:''});
  avisos.push(`${e.name}: férias até ${br(ate)}`);
 }
 return avisos.length?`Férias que continuam (30 dias desde o começo): ${avisos.join('; ')}. Confira e ajuste se for diferente.`:'';
}
/* deixa os dados no formato atual; devolve true quando a escala guardada é de uma versão antiga */
function normalizar(){
 S.aus??=[];
 for(const e of S.emps){if(!e.hs?.length)e.hs=[{g:e.g,t:e.t?.[0]||S.cfg.time[e.g][0]}];e.g=e.hs[0].g;delete e.t}
 if(S.v===2)return false;
 const abertos=[S.plan,...Object.values(S.months).map(m=>m.plan)],liberados=Object.values(S.months).map(m=>m.pub?.plan);
 for(const plan of[...abertos,...liberados])for(const r of Object.values(plan||{}))for(const c of Object.values(r))if(c.t){c.h=c.t[0];delete c.t}
 for(const plan of abertos)for(const r of Object.values(plan))for(const c of Object.values(r))if(!c.man)delete c.s;
 S.cfg.off=2;S.v=2;
 return true;
}

/* ---------- Equipe: até 3 horários por pessoa ---------- */
function camposDeHorarios(hs){
 return[0,1,2].map(i=>{const h=hs[i];return`<div class="horario"><label>${i?`Horário ${i+1} (opcional)`:'Horário de sempre'}<select name="g${i}">${opts(i?{'':'Não tem',...SN}:SN,h?.g??'')}</select></label><label>Entrada<input type="time" name="t${i}" value="${h?.t||''}"></label><label>Saída<input type="time" name="f${i}" value="${h?.f||''}"${h?.f?' data-manual="1"':''}></label><span class="mut" data-sai="${i}"></span></div>`}).join('');
}
function ligarHorarios(f){
 const ver=i=>{const g=f.elements['g'+i].value,t=f.elements['t'+i].value,s=f.elements['f'+i];
  const auto=g&&t?fm(hm(t)+duracao(t,P0,g)):'';
  if(!s.dataset.manual)s.value=auto;
  f.querySelector(`[data-sai="${i}"]`).textContent=!auto?'':s.dataset.manual&&s.value!==auto?`Saída ajustada por você (a calculada é ${auto})`:'Saída calculada. Toque para mudar.'};
 for(const i of[0,1,2]){
  const s=f.elements['f'+i];
  f.elements['g'+i].onchange=ev=>{f.elements['t'+i].value=ev.target.value?S.cfg.time[ev.target.value][0]:'';delete s.dataset.manual;ver(i)};
  f.elements['t'+i].oninput=()=>ver(i);
  s.oninput=()=>{if(s.value)s.dataset.manual='1';else delete s.dataset.manual;ver(i)};
  s.onblur=()=>ver(i);ver(i);
 }
}
function lerHorarios(f){
 const hs=[];
 for(const i of[0,1,2]){const g=f.get('g'+i),t=f.get('t'+i)||(g&&S.cfg.time[g][0]);if(g&&!hs.some(h=>h.g===g&&h.t===t)){const s=f.get('f'+i);hs.push(s&&s!==t&&s!==fm(hm(t)+duracao(t,P0,g))?{g,t,f:s}:{g,t})}}
 return hs;
}
function personForm(id){
 const e=S.emps.find(x=>x.id===id);
 modal(`<h2>${e?'Definir início':'Novo funcionário'}</h2><div class="row"><label>Nome<input name="name" required maxlength="40" value="${esc(e&&!e.name.startsWith('Nova ')?e.name:'')}"></label><label>Data de início<input type="date" name="start" required min="${P0}" max="${P1}" value="${P0}"></label></div>${camposDeHorarios(e?hsDe(e):[{g:'M',t:S.cfg.time.M[0]}])}<div class="row">${campoDeDomingo(e)}<label>Modo<select name="mode"><option value="t">Titular (conta na cobertura)</option><option value="tr">Treinamento (acompanha alguém)</option></select></label><label>Acompanha<select name="mentor">${opts(Object.fromEntries(S.emps.filter(x=>x.start&&!x.end&&x.id!==id).map(x=>[x.id,x.name])))}</select></label><label>Treino até<input type="date" name="until" value="${add(P0,15)}"></label></div><p class="mut">A escala dos outros não muda.</p>`,f=>{
  const name=f.get('name').trim(),start=f.get('start'),hs=lerHorarios(f);
  if(!name||nomeRepetido(name,id)){alertBox('Já existe alguém com esse nome. Use nome e sobrenome.');return false}
  const n=e||{id:'p'+S.n++,end:null};Object.assign(n,{name,g:hs[0].g,hs,dom:f.get('dom'),start,train:f.get('mode')==='tr'?{mentor:f.get('mentor'),until:f.get('until')}:null});
  if(!e)S.emps.push(n);
  delete S.plan[n.id];dropLater();incluir([n.id],start);if(S.pub)S.pub.stale=true;save();msg=`${name} entra em ${br(start)}. A escala dos outros não mudou.`;tab='Escala';render();
 });
 ligarHorarios($('#dlg form'));
}
function editarPessoa(id){
 const e=S.emps.find(x=>x.id===id);
 modal(`<h2>Editar ${esc(e.name)}</h2><div class="row"><label>Nome<input name="name" required maxlength="40" value="${esc(e.name)}"></label></div>${camposDeRH(e)}${camposDeHorarios(hsDe(e))}<div class="row">${campoDeDomingo(e)}</div><p class="mut">A escala só usa estes horários. A saída é calculada sozinha, mas você pode mudar. Ajustes feitos em um dia específico continuam.</p>`,f=>{
  const name=f.get('name').trim(),hs=lerHorarios(f);
  if(!name||nomeRepetido(name,id)){alertBox('Já existe alguém com esse nome. Use nome e sobrenome.');return false}
  if(name!==e.name&&S.hist[e.name]){S.hist[name]=S.hist[e.name];delete S.hist[e.name]}
  for(const m of[S,...Object.values(S.months)])for(const c of Object.values(m.plan[id]||{}))if(!c.man)delete c.s;
  const dom=f.get('dom'),mudouDom=dom!==domingoDe(e);
  Object.assign(e,{name,hs,g:hs[0].g,dom},lerRH(f));registrar('Cadastro de '+name+' atualizado');
  mudou();cover(S.plan,P0);csv=null;save();if(mudouDom)msg=`O domingo de ${name} mudou. Toque em Gerar de novo para aplicar.`;render()});
 ligarHorarios($('#dlg form'));
}

/* ---------- janelas de ajuste ---------- */
const escolhas=(nome,itens,marcado,classe='tipos')=>`<div class="${classe}">${itens.map(([v,t])=>`<label class="opcao"><input type="radio" name="${nome}" value="${esc(v)}"${v===marcado?' checked':''}><span>${esc(t)}</span></label>`).join('')}</div>`;
const tipos=(com,marcado)=>escolhas('c',[...(com?['W']:[]),...TIPOS_DE_AUSENCIA].map(k=>[k,SITUACAO[k]]),marcado);
/* folga de Natal e de Ano Novo são de 4 dias: já sugere o fim */
const fimSugerido=(cod,de)=>cod==='FN'||cod==='FAN'?add(de,3):cod==='FE'?add(de,29):de;

function ausencia(){
 const gente=sorted().filter(e=>!e.end);
 modal(`<h2>Marcar folga, férias ou atestado</h2><p class="mut">Quem? Pode escolher várias pessoas.</p><div class="tipos">${gente.map(e=>`<label class="opcao"><input type="checkbox" name="e" value="${e.id}"><span>${esc(e.name)}</span></label>`).join('')}</div><p class="mut">O quê?</p>${tipos(false,'X')}<div class="row"><label>Do dia<input type="date" name="de" required value="${day}"></label><label>Até o dia<input type="date" name="ate" required value="${day}"></label><label>Motivo (opcional)<input name="m" maxlength="60" placeholder="ex.: pediu a folga"></label></div>`,f=>{
  const ids=f.getAll('e'),de=f.get('de'),ate=f.get('ate'),cod=f.get('c');
  if(!ids.length){alertBox('Escolha pelo menos uma pessoa.');return false}
  if(ate<de){alertBox('A data final vem antes da inicial.');return false}
  if(ate>add(de,120)){alertBox('Marque no máximo 120 dias de uma vez.');return false}
  const faltas=marcar(ids,cod,de,ate,f.get('m').trim());registrarMarca(ids,cod,de,ate);
  setTimeout(()=>depoisDeMarcar(ids,faltas),0)});
 const f=$('#dlg form');
 f.addEventListener('change',ev=>{if(ev.target.name==='c'||ev.target.name==='de'){const de=f.elements.de.value;if(de)f.elements.ate.value=fimSugerido(new FormData(f).get('c'),de)}});
}
function vAusencias(){
 const l=(S.aus||[]).filter(a=>a.ate>=P0&&S.emps.some(e=>e.id===a.e)).sort((a,b)=>a.de.localeCompare(b.de));
 if(!l.length)return'';
 return`<div class="card"><h2>Férias, atestados e folgas marcadas</h2><div class="list">${l.map(a=>`<div><span><b>${esc(S.emps.find(e=>e.id===a.e).name)}</b><br><span class="mut">${SITUACAO[a.c]} · ${br(a.de)}${a.ate!==a.de?' a '+br(a.ate):''}</span></span><button data-tiraus="${S.aus.indexOf(a)}">Remover</button></div>`).join('')}</div></div>`;
}
function removerAusencia(i){
 const a=S.aus[i];if(!a)return;
 const nome=S.emps.find(e=>e.id===a.e)?.name||'';
 modal(`<p>Remover ${esc(SITUACAO[a.c].toLowerCase())} de ${esc(nome)} (${br(a.de)} a ${br(a.ate)})? A pessoa volta para a escala nesses dias.</p>`,()=>{marcar([a.e],'W',a.de,a.ate);render()});
}

function cellModal(id,d){
 const e=S.emps.find(x=>x.id===id),c=S.plan[id][d],trabalha=!isOff(c);
 const g=trabalha?turnoDe(e,c):e.g,t=trabalha?horario(e,c)[0]:entrada(e);
 let run=0;for(let x=add(d,-1);worked(e,x,S.plan)&&run<14;x=add(x,-1))run++;
 const same=S.emps.filter(x=>x.g===e.g&&x.id!==id&&S.plan[x.id]?.[d]&&!isOff(S.plan[x.id][d])).map(x=>x.name);
 const why=c.man?'Ajuste manual: '+c.man:c.rd?`Domingo de folga ${domingoDe(e)==='alt'?'intercalado':'do mês'}${domingoExtra()?', além das folgas da semana':''}.`:training(e,d)?'Em treinamento: segue quem acompanha.':isOff(c)?`Folga após ${run} dia(s) seguido(s). No turno ficam: ${same.join(', ')||'ninguém'}.`:c.s&&c.s!==e.g?`Cobre ${SN[c.s]}, que ficaria abaixo do mínimo.`:`Trabalho: ${run+1}º dia seguido.`;
 const outros=S.emps.filter(x=>x.id!==id&&S.plan[x.id]?.[d]);
 const resumo=(x,y)=>isOff(y)?SITUACAO[y.c]||'Folga':faixa(horario(x,y));
 const meus=hsDe(e).map(h=>[h.g+'|'+h.t,`${SN[h.g]} ${h.t}`]),atual=g+'|'+t,escolhido=meus.some(([v])=>v===atual)?atual:'outro';
 const cod=SITUACAO[c.c]?c.c:'X',a=ausenciaEm(id,d);
 modal(`<h2>${esc(e.name)} · ${WD[dow(d)]} ${br(d)}</h2><p class="mut">${esc(why)}</p>${tipos(true,cod)}
 <div data-trab><p class="mut">Horário de entrada</p>${escolhas('hh',[...meus,['outro','Outro horário']],escolhido)}
  <div class="row" data-outro><label>Turno<select name="g">${opts(SN,g)}</select></label><label>Entrada<input type="time" name="de" value="${t}"></label></div>
  <p class="mut">Hora extra</p>${escolhas('x',[['0','Sem extra'],['30','+30 min'],['60','+1 hora'],['120','+2 horas']],String(c.x||0))}
  <div class="row"><label>Horário de saída<input type="time" name="fim" value="${trabalha?fm(hm(t)+horario(e,c)[1]):''}"></label><button type="button" data-auto>Usar a calculada</button></div>
  <p><b data-saida></b></p></div>
 <div class="row"><label data-ate>Até o dia<input type="date" name="ate" min="${d}" value="${a&&a.ate>d?a.ate:d}"></label><label>Motivo (opcional)<input name="m" maxlength="60" placeholder="ex.: trocou o horário"></label></div>
 <details><summary>Trocar de lugar com outra pessoa</summary><label>Trocar com<select name="com">${opts({'':'ninguém',...Object.fromEntries(outros.map(x=>[x.id,`${x.name} (${resumo(x,S.plan[x.id][d])})`]))},'')}</select></label></details>`,f=>{
  const cod=f.get('c'),m=f.get('m').trim(),com=f.get('com');
  if(com){const o=outros.find(x=>x.id===com),a=S.plan[id][d],b=S.plan[com][d];
   const leva=(quem,dono,y)=>{const man=m||'trocou com '+dono.name;if(isOff(y))return{c:y.c,man};
    const g=turnoDe(dono,y),[t,du]=horario(dono,y),fixa=y.f||saidaFixa(dono,g,t);
    return casa(quem,'W',g,t,fixa?0:y.x,man,fixa?fm(hm(t)+du):'')};
   registrar(`Troca em ${br(d)}: ${e.name} e ${o.name}`);recortar(id,d,d);recortar(com,d,d);S.plan[id][d]=leva(e,o,b);S.plan[com][d]=leva(o,e,a);mudou();render();return}
  if(cod!=='W'){const ate=f.get('ate')>d?f.get('ate'):d;
   if(ate>add(d,120)){alertBox('Marque no máximo 120 dias de uma vez.');return false}
   const faltas=marcar([id],cod,d,ate,m);registrarMarca([id],cod,d,ate);setTimeout(()=>depoisDeMarcar([id],faltas),0);return}
  const[g2,t2]=f.get('hh')==='outro'?[f.get('g'),f.get('de')||entrada(e,f.get('g'))]:f.get('hh').split('|');
  const x=+f.get('x'),fim=f.get('fim'),digitada=manual&&fim&&fim!==t2&&fim!==fm(hm(t2)+duracaoDe(e,g2,t2,x));
  registrar(`Ajuste de ${e.name} em ${br(d)}`);recortar(id,d,d);S.plan[id][d]=casa(e,'W',g2,t2,digitada?0:x,m||'ajuste',digitada?fim:'');mudou();render()});
 const f=$('#dlg form');
 let manual=!!c.f;
 const ver=()=>{
  const d2=new FormData(f),trab=d2.get('c')==='W',outro=d2.get('hh')==='outro';
  f.querySelector('[data-trab]').hidden=!trab;f.querySelector('[data-ate]').hidden=trab;f.querySelector('[data-outro]').hidden=!outro;
  const[g2,t2]=outro?[d2.get('g'),d2.get('de')]:d2.get('hh').split('|');
  const auto=t2?fm(hm(t2)+duracaoDe(e,g2,t2,+d2.get('x'))):'';
  if(!manual)f.elements.fim.value=auto;
  const fim=f.elements.fim.value||auto,ajustada=manual&&fim!==auto;
  f.querySelector('[data-auto]').hidden=!ajustada;
  f.querySelector('[data-saida]').textContent=t2?`Entra ${t2} · sai ${fim} · ${emHoras(ate(t2,fim))} no local${ajustada?' · saída ajustada por você':''}`:'';
 };
 f.querySelector('[data-auto]').onclick=()=>{manual=false;ver()};
 /* digitou a saída: vale a dele; trocou o horário ou a hora extra: volta a calcular */
 f.addEventListener('change',ev=>{const n=ev.target.name;if(n==='c'&&ev.target.value!=='W')f.elements.ate.value=fimSugerido(ev.target.value,d);if(n==='hh'||n==='x')manual=false;ver()});
 f.addEventListener('input',ev=>{const n=ev.target.name;if(n==='fim')manual=!!ev.target.value;if(n==='hh'||n==='x')manual=false;ver()});ver();
}
