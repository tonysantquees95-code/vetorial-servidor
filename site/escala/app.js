let P0,P1,month=0,OLD=[];
const iso=d=>d.toISOString().slice(0,10),dt=s=>new Date(s+'T12:00:00Z'),add=(s,n)=>{const d=dt(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)};
const range=(a,b)=>{const r=[];for(let d=a;d<=b;d=add(d,1))r.push(d);return r};
const dow=s=>dt(s).getUTCDay(),WD=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'],br=s=>s.slice(8)+'/'+s.slice(5,7),wk=s=>add(s,-((dow(s)+6)%7));
const SN={M:'Manhã',I:'Intermediário',T:'Tarde',N:'Noite'},OFF=['X','D','FF','FFA','FE','FN','FAN','JE','AB','CB','AT'];
const hm=t=>{const[h,m]=t.split(':').map(Number);return h*60+m},fm=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const $=s=>document.querySelector(s);

/* ---------- escala anterior ---------- */
const toCSV=h=>['Nome;Turno;'+OLD.map(br).join(';'),...Object.entries(h).map(([n,r])=>[n,r.g,...r.c].join(';'))].join('\n');
function periodo(){OLD=range(...S.old)}

/* ---------- estado ---------- */
/* conta nova começa vazia: a pessoa importa a escala antiga ou cadastra a equipe */
function vazio(){
 const h=new Date(),ontem=add(iso(new Date(Date.UTC(h.getFullYear(),h.getMonth(),1,12))),-1);
 return{v:2,aus:[],old:[ontem,ontem],months:{},emps:[],hist:{},plan:{},lock:add(ontem,1),manual:[],made:'',released:'',pub:null,n:1,rascunho:[],
 cfg:{off:2,rest:11,min:{M:2,I:0,T:2,N:2},max:5,corte:1,time:{M:['07:00',564],I:['11:00',564],T:['15:00',564],N:['23:00',520]}}};
}
/* a antiga equipe de mentira, para quem abriu a versão de teste antes */
const NOMES_DE_EXEMPLO='Ana,Bruno,Carla,Diego,Elisa,Fábio,Gabi,Hugo,Íris,João';
const KEY='escala-teste-2';let S,MODO='',AC={},CONTA=null; /* KEY: teste antigo guardado só no aparelho */
const save=()=>{if(month>=0&&S.months)S.months[P0]={plan:S.plan,lock:S.lock,changed:S.changed,pub:S.pub};salvarNoServidor()};

/* ---------- motor de regras ---------- */
const active=(e,d)=>e.start&&d>=e.start&&(!e.end||d<e.end);
const training=(e,d)=>e.train&&d<=e.train.until;
const isOff=c=>!c||OFF.includes(c.c)||c.c==='FA';
const turnoDe=(e,c)=>c.s||e.g;
/* turno trabalhado em um dia: [início, duração] em minutos, ou null */
function worked(e,d,plan){
 const saved=d<P0?Object.values(S.months||{}).find(m=>m.plan[e.id]?.[d]):null;
 if(saved)plan=saved.plan;
 if(d>=P0||saved){const c=plan[e.id]?.[d];if(!c||isOff(c))return null;const[t,du]=horario(e,c);return[hm(t),du]}
 const h=S.hist[e.name],i=OLD.indexOf(d);if(!h||i<0)return null;const v=h.c[i];
 if(v&&isNaN(v))return null;return[v?v*60:hm(entrada(e,h.g)),S.cfg.time[h.g][1]];
}
const rest=(a,b)=>1440+b[0]-(a[0]+a[1]);
function tail(e,before){let n=0,d=add(before,-1);while(n<14&&worked(e,d,S.plan)){n++;d=add(d,-1)}return n}
function need(e,days){ /* folgas exigidas na semana */
 const av=days.filter(d=>{const a=ausenciaEm(e.id,d);return active(e,d)&&(!a||a.c==='X')}).length;
 const known=d=>(S.hist[e.name]&&OLD.includes(d))||Object.values(S.months||{}).some(m=>m.plan[e.id]?.[d]);
 /* só folga de verdade conta: férias, atestado ou falta não gastam as folgas da semana */
 const folgou=d=>{const m=Object.values(S.months||{}).find(m=>m.plan[e.id]?.[d]),v=m?m.plan[e.id][d].c:S.hist[e.name]?.c[OLD.indexOf(d)];return['X','D','FF'].includes(v)};
 const w=wk(days[0]),before=w<days[0]?range(w,add(days[0],-1)).filter(d=>d<P0&&known(d)&&folgou(d)).length:0;
 /* semana que começou antes desta escala: dá o que falta para fechar as folgas dela */
 if(days[0]===P0&&w<P0&&range(w,add(P0,-1)).every(known))return Math.max(0,Math.min(av,S.cfg.off-before));
 return Math.round(S.cfg.off*av/7);
}
function weeks(){const m={};for(const d of range(P0,P1))(m[wk(d)]??=[]).push(d);return Object.values(m)}
let seed=7,semente=7;const rnd=()=>(seed=(seed*48271)%2147483647)/2147483647;

function optimize(plan,ids,from,prev){
 const days=range(P0,P1),emps=S.emps.filter(e=>e.start),tails={},units=[];
 for(const e of emps)tails[e.id]=tail(e,P0);
 for(const e of emps.filter(e=>ids.includes(e.id)))for(const w of weeks()){
  const free=w.filter(d=>d>=from&&active(e,d)&&!plan[e.id][d].fix);
  const have=w.filter(d=>plan[e.id][d]&&(plan[e.id][d].fix||d<from)&&folgaDaSemana(plan[e.id][d])).length;
  const k=Math.max(0,Math.min(free.length,need(e,w)-have));
  const pool=[...free].sort(()=>rnd()-.5);free.forEach(d=>plan[e.id][d].c='W');pool.slice(0,k).forEach(d=>plan[e.id][d].c='X');
  if(k&&k<free.length)units.push({e,free});
 }
 const personCost=e=>{let run=tails[e.id],c=0,sa=0,any=0;
  for(const d of days){const x=plan[e.id][d];if(!x){run=0;continue}any++;
   if(isOff(x)){run=0;if(dow(d)===6)sa++}else{run++;if(run>S.cfg.max)c+=300}
   if(prev&&d>=from&&prev[e.id]?.[d]&&prev[e.id][d].c!==x.c)c+=20}
  return c+sa*sa*14+(any>13&&!sa?250:0)};
 const dayCost=d=>{let c=0,inter=0,def=0;const n={M:0,I:0,T:0,N:0},off={M:0,I:0,T:0,N:0},tot={M:0,I:0,T:0,N:0};
  for(const e of emps){const x=plan[e.id][d];if(!x||training(e,d))continue;tot[e.g]++;if(isOff(x))off[e.g]++;else n[e.g]++}
  for(const g in n){const m=S.cfg.min[g];if(m&&tot[g]){const k=Math.max(0,m-n[g]);def+=k;if(n[g]===0)c+=900}c+=12*off[g]*off[g]}
  return c+500*Math.max(0,def-n.I)+60*def};
 const pc={},dc={};emps.forEach(e=>pc[e.id]=personCost(e));days.forEach(d=>dc[d]=dayCost(d));
 let temp=200;
 for(let i=0;i<60000&&units.length;i++,temp*=.99988){
  const u=units[rnd()*units.length|0],r=plan[u.e.id];
  const offs=u.free.filter(d=>r[d].c==='X'),ons=u.free.filter(d=>r[d].c==='W');
  const a=offs[rnd()*offs.length|0],b=ons[rnd()*ons.length|0];
  const before=pc[u.e.id]+dc[a]+dc[b];r[a].c='W';r[b].c='X';
  const p=personCost(u.e),x=dayCost(a),y=dayCost(b),delta=p+x+y-before;
  if(delta<=0||rnd()<Math.exp(-delta/(temp+.5))){pc[u.e.id]=p;dc[a]=x;dc[b]=y}else{r[a].c='X';r[b].c='W'}
 }
}
/* quem tem mais de um horário cobre o turno abaixo do mínimo: só nos horários dele e com 11h de descanso */
function cover(plan,from){
 const dias=range(from,P1),presentes=d=>S.emps.filter(e=>active(e,d)&&plan[e.id]?.[d]&&!isOff(plan[e.id][d])&&!training(e,d));
 for(const d of dias)for(const e of presentes(d))if(!plan[e.id][d].man)delete plan[e.id][d].s;
 for(const d of dias){
  const here=presentes(d),count=g=>here.filter(e=>(plan[e.id][d].s||e.g)===g).length;
  for(const g of['N','M','T','I']){
   const quem=here.filter(e=>e.g!==g&&pode(e,g)&&!plan[e.id][d].man&&!plan[e.id][d].s).sort((a,b)=>(a.g!=='I')-(b.g!=='I'));
   for(const e of quem){
    if(count(g)>=S.cfg.min[g])break;
    if(e.g!=='I'&&count(e.g)<=S.cfg.min[e.g])continue; /* não desfalca o turno de casa */
    plan[e.id][d].s=g;
    const t=worked(e,d,plan),p=worked(e,add(d,-1),plan),n=worked(e,add(d,1),plan);
    if((p&&rest(p,t)<S.cfg.rest*60)||(n&&rest(t,n)<S.cfg.rest*60))delete plan[e.id][d].s;
   }
  }
 }
}
function falta(plan,from){let f=0;for(const d of range(from,P1))for(const g of['M','T','N']){const tem=S.emps.filter(e=>e.g===g&&active(e,d)).length;if(!tem)continue;const on=S.emps.filter(e=>active(e,d)&&!training(e,d)&&plan[e.id]?.[d]&&!isOff(plan[e.id][d])&&(plan[e.id][d].s||e.g)===g).length,k=Math.max(0,S.cfg.min[g]-on);f+=k+(k&&on<2?2:0)+(k&&!on?5:0)}return f}
const excluida=()=>!!S.excluidas?.includes(P0);
function generate(from){
 if(excluida())return 0;
 const base=S.plan;let melhor=null;
 for(const n of[7,101,5003,90001]){S.plan=base;semente=n;const q=build(from),f=falta(S.plan,from);if(!melhor||f<melhor.f)melhor={f,q,plan:S.plan,changed:S.changed};if(!f)break}
 S.plan=melhor.plan;S.changed=melhor.changed;dropLater();if(S.pub)S.pub.stale=true;save();return melhor.q;
}
function build(from){
 const prev=Object.keys(S.plan).length?S.plan:null,plan={};
 S.plan0=prev;
 for(const e of S.emps.filter(e=>e.start)){plan[e.id]={};
  for(const d of range(P0,P1)){
   const old=prev?.[e.id]?.[d];
   if(d<from){if(old)plan[e.id][d]={...old};continue}
   if(!active(e,d))continue;
   const a=ausenciaEm(e.id,d);
   plan[e.id][d]=a?{...celaDeAusencia(a),fix:true}:old?.man&&!old.aus?{...old,fix:true}:{c:'W'};
  }}
 const tr=S.emps.filter(e=>e.start&&e.train),rest_=S.emps.filter(e=>e.start&&!e.train).map(e=>e.id);
 seed=semente;S.plan=plan;
 for(const e of ordemDeDomingo(S.emps.filter(e=>e.start)))domingos(plan,e,d=>d>=from&&!!plan[e.id][d]&&!plan[e.id][d].fix);
 optimize(plan,rest_,from,prev);
 for(const e of tr){for(const d of range(from,P1)){const x=plan[e.id][d],m=plan[e.train.mentor]?.[d];if(x&&!x.man&&training(e,d)){x.c=m&&!isOff(m)?'W':'X';x.fix=true}}}
 optimize(plan,tr.map(e=>e.id),from,prev);
 cover(plan,from);
 for(const r of Object.values(plan))for(const x of Object.values(r))delete x.fix;
 delete S.plan0;S.plan=plan;
 let changed=[];if(prev)for(const e of S.emps)for(const d of range(from,P1)){const a=prev[e.id]?.[d],b=plan[e.id]?.[d];if(a&&(a.c!==b?.c||a.s!==b?.s))changed.push(e.id+d)}
 S.changed=changed;return changed.length;
}
/* o "mês" da empresa começa no dia de corte (ex.: 16 = vai do dia 16 ao dia 15) */
const diaDeCorte=d=>Math.min(dt(d).getUTCDate(),28);
const corte=()=>S.cfg.corte||diaDeCorte(add(S.old[1],1));
const noCorte=(d,c,k)=>{const x=dt(d);return iso(new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+k,c,12)))};
function periodos(ultimo,c,n){
 const ini=add(ultimo,1);let k=dt(ini).getUTCDate()<c?0:1;
 if(range(ini,add(noCorte(ini,c,k),-1)).length<7)k++; /* sobra curta junta com o mês seguinte */
 return[n?noCorte(ini,c,k+n-1):ini,add(noCorte(ini,c,k+n),-1)];
}
const bounds=n=>periodos(S.old[1],corte(),n);
/* a próxima segue a anterior: começa no mesmo dia (arquivo com mais de um mês: dia seguinte ao último) */
const corteDaAnterior=dd=>diaDeCorte(dd.length<=31?dd[0]:add(dd.at(-1),1));
const opcoesDeCorte=c=>opts(Object.fromEntries(Array.from({length:28},(_,i)=>[i+1,i?`Do dia ${i+1} ao dia ${i}`:'Do dia 1 ao fim do mês'])),String(c));
function refazerPeriodos(){delete S.importada;delete S.importados;delete S.excluidas;month=0;[P0,P1]=bounds(0);day=P0;S.months={};S.plan={};S.lock=P0;S.pub=null;S.changed=[];generate(P0);S.changed=[]}
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const title=n=>{const[a,b]=bounds(n);return`${br(a)} a ${br(b)}/${b.slice(0,4)}`};
function stash(){if(month>=0)S.months[P0]={plan:S.plan,lock:S.lock,changed:S.changed,pub:S.pub}}
function go(n){
 if(n<-1||n>11)return;
 stash();month=n;[P0,P1]=bounds(Math.max(n,0));
 const m=S.months[P0];
 if(m){Object.assign(S,{plan:m.plan,lock:m.lock,changed:m.changed,pub:m.pub});completar()}
 else{Object.assign(S,{plan:{},lock:P0,changed:[],pub:null});generate(P0)}
 day=P0;msg='';save();
}
/* mudou um mês: os seguintes ainda não liberados são refeitos ao abrir */
const temAjuste=m=>Object.values(m.plan).some(r=>Object.values(r).some(x=>x.man&&!x.aus));
function dropLater(){for(const k of Object.keys(S.months))if(k>P0){const m=S.months[k];if(m.pub)m.pub.stale=true;else if(!temAjuste(m)&&!S.importados?.includes(k))delete S.months[k]}}
/* quem entrou depois ganha os dias dele sem mexer no que já está pronto */
function incluir(ids,desde){
 if(excluida())return;
 const novos=S.emps.filter(e=>ids.includes(e.id)&&e.start);
 for(const e of S.emps.filter(e=>e.start))S.plan[e.id]??={};
 for(const e of novos){for(const d of range(P0,P1))if(d>=desde&&active(e,d)){const a=ausenciaEm(e.id,d);S.plan[e.id][d]??=a?{...celaDeAusencia(a),fix:true}:{c:'W'}}}
 for(const e of ordemDeDomingo(novos))domingos(S.plan,e,d=>d>=desde&&S.plan[e.id][d]?.c==='W'&&!S.plan[e.id][d].fix);
 optimize(S.plan,novos.map(e=>e.id),desde,null);
 for(const e of novos)for(const x of Object.values(S.plan[e.id]))delete x.fix;
}
const completar=()=>{const faltam=S.emps.filter(e=>e.start&&!e.end&&!Object.keys(S.plan[e.id]||{}).length&&e.start<=P1).map(e=>e.id);if(faltam.length)incluir(faltam,P0)};
function alerts(){
 if(excluida())return[];
 const out=[],cov={};
 for(const d of range(P0,P1))for(const g of['M','T','N']){
  const on=S.emps.filter(e=>active(e,d)&&!training(e,d)&&S.plan[e.id]?.[d]&&!isOff(S.plan[e.id][d])&&(S.plan[e.id][d].s||e.g)===g).length;
  if(on<S.cfg.min[g])(cov[g+(on<2?'|'+on:'|b')]??=[]).push(br(d));
 }
 for(const g of['M','T','N']){const tem=S.emps.filter(e=>e.g===g&&active(e,P1)).length,precisa=Math.ceil(S.cfg.min[g]*7/(7-S.cfg.off));if(tem&&tem<precisa)out.push({bad:true,t:`${SN[g]}: para manter ${S.cfg.min[g]} por dia nesta escala são precisas ${precisa} pessoas, e há ${tem}. Inclua alguém ou ajuste as regras.`})}
 for(const[k,v]of Object.entries(cov)){const[g,n]=k.split('|');out.push({bad:true,t:`${SN[g]}: ${n==='1'?'só 1 pessoa no turno':n==='0'?'turno sem ninguém':'abaixo do mínimo'} em ${v.length} dia(s): ${v.join(', ')}`})}
 for(const e of S.emps.filter(e=>e.start)){
  let run=tail(e,P0),worst=0,when='';const short=[];
  for(const d of range(P0,P1)){const t=worked(e,d,S.plan);
   if(t){run++;if(run>S.cfg.max&&run>worst){worst=run;when=br(d)}const p=worked(e,add(d,-1),S.plan);if(p&&rest(p,t)<S.cfg.rest*60)short.push(br(d))}else run=0}
  if(worst)out.push({bad:worst>6,t:`${e.name}: ${worst} dias seguidos até ${when}`});
  if(short.length)out.push({bad:true,t:`${e.name}: menos de ${S.cfg.rest}h de descanso antes de ${short.join(', ')}`});
  for(const w of weeks()){const av=w.filter(d=>active(e,d));if(av.length<7)continue;const off=av.filter(d=>{const x=S.plan[e.id]?.[d];return isOff(x)&&!(x?.rd&&domingoExtra())}).length;if(off<S.cfg.off)out.push({bad:true,t:`${e.name}: ${off} folga(s) na semana de ${br(w[0])}`})}
  const av=range(P0,P1).filter(d=>active(e,d));
  out.push(...alertasDeDomingo(e));
  if(av.filter(d=>dow(d)===6).length>1&&!av.some(d=>dow(d)===6&&isOff(S.plan[e.id]?.[d])))out.push({bad:false,t:`${e.name}: nenhum sábado de folga`});
 }
 return out;
}
/* onde estão os problemas, para pintar na grade: casas (pessoa+dia) e dias com turno abaixo do mínimo */
function marcasDeErro(){
 const casas=new Set(),dias=new Set();
 if(excluida())return{casas,dias};
 for(const d of range(P0,P1))for(const g of['M','T','N']){
  if(!S.emps.some(e=>e.g===g&&active(e,d)))continue;
  if(S.emps.filter(e=>active(e,d)&&!training(e,d)&&S.plan[e.id]?.[d]&&!isOff(S.plan[e.id][d])&&(S.plan[e.id][d].s||e.g)===g).length<S.cfg.min[g])dias.add(d);
 }
 for(const e of S.emps.filter(e=>e.start)){let run=tail(e,P0);
  for(const d of range(P0,P1)){const t=worked(e,d,S.plan);if(!t){run=0;continue}
   const p=worked(e,add(d,-1),S.plan);if(++run>6||(p&&rest(p,t)<S.cfg.rest*60))casas.add(e.id+d)}
 }
 return{casas,dias};
}
/* ---------- importação da escala que está valendo: entra como está, para ajustar aqui ---------- */
const trabalhou=v=>!v||v==='I'||!isNaN(v);
function usarVigente(dd,pessoas,hoje){
 const c=S.cfg.corte,ref=hoje<dd.at(-1)?hoje:dd.at(-1);
 let ini=noCorte(ref,c,dt(ref).getUTCDate()>=c?0:-1);if(ini<dd[0])ini=dd[0];
 const antes=add(ini,-1),n=dd.filter(d=>d<ini).length;
 S.old=n?[dd[0],antes]:[antes,antes];periodo();S.hist={};
 if(n)for(const p of pessoas)S.hist[p.name]={g:p.g,c:p.c.slice(0,n)};
 month=0;[P0,P1]=bounds(0);S.months={};S.pub=null;S.changed=[];S.aus=[];
 const avisos=[],fim=dd.at(-1);
 delete S.excluidas;S.importados=[];
 S.emps.forEach((e,k)=>{
  const v=pessoas[k].c,primeiro=v.findIndex(x=>x!=='-');
  e.start=primeiro>0&&dd[primeiro]>ini?dd[primeiro]:ini;
  /* férias, atestado etc. viram ausência por período, para continuar valendo na escala seguinte */
  for(let i=0,j;i<dd.length;i=j){
   for(j=i+1;j<dd.length&&v[j]===v[i];)j++;
   const cod=v[i];if(dd[j-1]<ini||cod==='X'||!TIPOS_DE_AUSENCIA.includes(cod))continue;
   let ate=dd[j-1];
   if(cod==='FE'&&j===dd.length&&i&&add(dd[i],29)>ate){ate=add(dd[i],29);avisos.push(`${e.name}: férias até ${br(ate)}`)}
   S.aus.push({e:e.id,c:cod,de:dd[i],ate,m:''});
  }
 });
 const preencher=()=>{const plan={};
  S.emps.forEach((e,k)=>{plan[e.id]={};
   for(const d of range(P0,P1)){
    const x=pessoas[k].c[dd.indexOf(d)];if(x===undefined||x==='-'||!active(e,d))continue;
    if(!trabalhou(x)){const a=ausenciaEm(e.id,d);plan[e.id][d]=a?celaDeAusencia(a):{c:x};continue}
    if(!x||x==='I'||+x===Math.floor(hm(entrada(e))/60)){plan[e.id][d]={c:'W'};continue}
    const t=fm(x*60),g=turnoDaHora(t);plan[e.id][d]=casa(e,'W',g,t,0,g===e.g?'':'escala importada');
   }});
  S.plan=plan;
 };
 preencher();
 if(P1>=VIRADA_42)S.cfg.off=2;
 if(fim<P1){S.lock=add(fim,1);generate(S.lock);S.changed=[]}
 const atual={plan:S.plan,lock:P0,changed:[],pub:null},ini0=P0;let ultimo=P1;S.months[P0]=atual;
 for(let k=1;fim>ultimo&&k<=11;k++){
  month=k;[P0,P1]=bounds(k);Object.assign(S,{lock:P0,changed:[],pub:null});preencher();
  if(fim<P1)generate(add(fim,1));
  S.months[P0]={plan:S.plan,lock:P0,changed:[],pub:null};S.importados.push(P0);ultimo=P1;
 }
 month=0;[P0,P1]=bounds(0);Object.assign(S,atual);
 if(ultimo>P1)avisos.push(`Também carreguei de ${br(add(P1,1))} a ${br(ultimo)}: use a seta › para ver.`);
 if(fim<ultimo)avisos.push(`os dias depois de ${br(fim)} foram sugeridos pelo app`);
 S.lock=hoje>P0&&hoje<=P1?hoje:P0;S.importada=P0;day=S.lock;
 const ruins=alerts().filter(a=>a.bad).length;
 return[`Escala de ${br(P0)} a ${br(P1)} importada. ${ruins?`Encontrei ${ruins} problema(s): estão em vermelho na grade e na aba Alertas.`:'Não encontrei problemas.'} Toque em qualquer casa para ajustar.`,...avisos].join(' ');
}

/* ---------- importação ---------- */
function parseCSV(text){
 const L=text.trim().split(/\r?\n/).filter(Boolean);if(L.length<2)throw'Cole o cabeçalho e pelo menos um funcionário.';
 const sep=L[0].includes('\t')?'\t':L[0].includes(';')?';':',',head=L[0].split(sep);
 let ano=new Date().getFullYear(),ant=0;
 let dates=head.slice(2).map(h=>{const m=h.trim().match(/^(\d{1,2})\/(\d{1,2})/);if(!m||+m[2]<1||+m[2]>12||+m[1]<1||+m[1]>31)throw'Data inválida no cabeçalho: '+h;if(+m[2]<ant)ano++;ant=+m[2];return`${ano}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`});
 if(dates.length&&dt(dates.at(-1))-new Date()>200*864e5)dates=dates.map(d=>(+d.slice(0,4)-1)+d.slice(4));
 /* em dezembro, uma escala que começa em janeiro é do ano que vem */
 else if(dates.length&&new Date()-dt(dates.at(-1))>200*864e5)dates=dates.map(d=>(+d.slice(0,4)+1)+d.slice(4));
 if(dates.length<7||dates.length>62||dates.some((d,i)=>i&&d!==add(dates[i-1],1)))throw'Use de 7 a 62 dias seguidos no cabeçalho.';
 const people=L.slice(1).map(l=>{const f=l.split(sep).map(x=>x.trim()),g=(f[1]||'').toUpperCase();
  if(!f[0]||!SN[g])throw`Linha "${f[0]}": o turno deve ser M, I, T ou N.`;
  const c=dates.map((_,i)=>(f[i+2]||'').toUpperCase());
  const bad=c.find(v=>v&&v!=='I'&&v!=='FA'&&v!=='-'&&!OFF.includes(v)&&!(Number(v)>=0&&Number(v)<24));if(bad)throw`Código desconhecido "${bad}" em ${f[0]}.`;
  return{name:f[0],g,c}});
 return{dates,people};
}
function extract(p,dates){
 const work=v=>!v||v==='I'||!isNaN(v);let last=-1,run=0,sun='';
 p.c.forEach((v,i)=>{if(work(v))last=i;if(v!=='-'&&!work(v)&&dow(dates[i])===0)sun=br(dates[i])});
 for(let i=p.c.length-1;i>=0&&work(p.c[i]);i--)run++;
 const freq={};p.c.forEach(v=>{if(work(v)){const h=v&&v!=='I'?+v:hm(S.cfg.time[p.g][0])/60;freq[h]=(freq[h]||0)+1}});
 const usual=Object.entries(freq).sort((a,b)=>b[1]-a[1])[0]?.[0];
 const start=last<0?null:p.c[last]&&p.c[last]!=='I'?p.c[last]*60:hm(S.cfg.time[p.g][0]);
 return{last:last<0?'—':`${br(dates[last])} ${fm(start)}–${fm(start+S.cfg.time[p.g][1])}`,run,usual:usual?fm(Math.round(usual*60)):'—',sun:sun||'não consta'};
}

/* ---------- telas ---------- */
let tab='Hoje',view='grade',painel='',day,csv=null,imported=null,msg='';

function modal(html,ok){const d=$('#dlg');d.innerHTML=`<form>${html}<div class="row" style="justify-content:flex-end">${ok?'<button type="button" value="no">Cancelar</button><button class="pri">Confirmar</button>':'<button class="pri">Fechar</button>'}</div></form>`;
 d.querySelector('[value=no]')?.addEventListener('click',()=>d.close());
 d.querySelector('form').onsubmit=ev=>{ev.preventDefault();if(!ok||ok(new FormData(ev.target))!==false)d.close()};d.showModal()}
/* no horário principal a casa fica em branco; só aparece o que foge dele */
const label=(e,c)=>!c?'':c.c!=='W'?c.c:(turnoDe(e,c)!==e.g||(c.h&&c.h!==entrada(e,e.g))?horario(e,c)[0].slice(0,2):'')+(c.x?'+':'')+(c.f?'*':'');
const klass=(e,c)=>!c?'':c.c==='W'?(c.s||e.g):c.c==='FE'?'FE':'X';
const faixa=([t,du])=>`${t}–${fm(hm(t)+du)}`;
const times=g=>faixaDe(S.cfg.time[g][0],g);
const opts=(o,v)=>Object.entries(o).map(([k,t])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(t)}</option>`).join('');
const sorted=()=>S.emps.filter(e=>e.start).sort((a,b)=>'MITN'.indexOf(a.g)-'MITN'.indexOf(b.g));

const monthBar=()=>`<div class="row months"><button data-month="-1" ${month<0||(!month&&!Object.keys(S.hist).length)?'disabled':''} aria-label="Mês anterior">‹</button><b>${month<0?br(S.old[0])+' a '+br(S.old[1]):title(month)}</b><button data-month="1" ${month>=11?'disabled':''} aria-label="Próximo mês">›</button>${month!==0?'<button data-now>Voltar à atual</button>':''}</div>`;
const head=(days,ruins)=>days.map(d=>`<th class="${[0,6].includes(dow(d))?'we':''} ${dow(d)===0?'eow':''} ${ruins?.has(d)?'erro':''} ${d===hojeLocal()?'hoje':''}">${WD[dow(d)]}<br>${br(d)}</th>`).join('');
function vOld(){
 return`<div class="card">${monthBar()}<p class="mut">Escala anterior, somente consulta. Em branco = trabalhou.</p><div class="scroll"><table><tr><th class="n">Nome</th>${head(OLD)}</tr>${Object.entries(S.hist).map(([n,r])=>`<tr><td class="n">${esc(n)}<br><span class="mut">${SN[r.g]}</span></td>${r.c.map((v,i)=>`<td class="${dow(OLD[i])===0?'eow':''}"><span class="chip ${v==='FE'?'FE':v&&isNaN(v)?'X':r.g}">${esc(v)}</span></td>`).join('')}</tr>`).join('')}</table></div></div>`;
}
function vEscala(){
 if(month<0)return vOld();
 if(excluida())return`<div class="card">${monthBar()}<h2>Escala excluída</h2><p class="mut">A equipe, as regras, as ausências e os acessos continuam. Nada é criado até você escolher.</p>${msg?`<p class="warn">${esc(msg)}</p>`:''}<div class="row"><button class="pri" data-act="nova">Gerar uma escala nova</button><button data-tab="Importar">Importar uma escala pronta</button></div></div>`;
 const days=range(P0,P1),al=alerts(),bad=al.filter(a=>a.bad).length,erros=marcasDeErro();
 let body;
 if(view==='grade')body=`<div class="scroll"><table><tr><th class="n">Nome</th>${head(days,erros.dias)}<th>Dom</th><th>Sáb</th></tr>${sorted().map(e=>`<tr><td class="n">${esc(e.name)}<br><span class="mut">${SN[e.g]}</span></td>${days.map(d=>{const c=S.plan[e.id]?.[d];return`<td class="${dow(d)===0?'eow':''}">${c?`<button class="${klass(e,c)} ${c.man?'man':''} ${S.changed?.includes(e.id+d)?'chg':''} ${erros.casas.has(e.id+d)?'erro':''}" data-cell="${e.id}|${d}" aria-label="${esc(e.name)} ${br(d)}">${label(e,c)}</button>`:'–'}</td>`}).join('')}${[0,6].map(w=>`<td>${days.filter(d=>dow(d)===w&&S.plan[e.id]?.[d]&&isOff(S.plan[e.id][d])).length}</td>`).join('')}</tr>`).join('')}</table></div>`;
 else{const on=sorted().filter(e=>S.plan[e.id]?.[day]);
  body=`<div class="row months"><button data-day="-1" aria-label="Dia anterior">‹</button><select id="day" aria-label="Dia">${opts(Object.fromEntries(days.map(d=>[d,WD[dow(d)]+' '+br(d)])),day)}</select><button data-day="1" aria-label="Próximo dia">›</button></div>`+
  ['M','I','T','N','off'].map(g=>{const l=on.filter(e=>{const c=S.plan[e.id][day];return g==='off'?isOff(c):!isOff(c)&&(c.s||e.g)===g});
   return`<h2 class="turno"><span>${g==='off'?'De folga':SN[g]} · ${l.length}</span>${g==='off'?'':'<span class="mut">'+times(g)+'</span>'}</h2><div class="row">${l.map(e=>{const c=S.plan[e.id][day],h=g!=='off'&&faixa(horario(e,c));return`<button class="${klass(e,c)}" data-cell="${e.id}|${day}">${esc(e.name)}${training(e,day)?' (treino)':''}${g==='off'?(c.c==='X'?'':' · '+c.c):h===times(g)?'':' · '+h}</button>`}).join('')||'<span class="mut">ninguém</span>'}</div>`}).join('')}
 const situacao=S.pub?`Liberada por ${esc(S.pub.released)} · feita por ${esc(S.pub.made)}${S.pub.stale?' · <b class="warn">há alterações ainda não liberadas</b>':''}`:'Ainda não liberada.';
 const paineis={
  liberar:`<div class="card painel"><h2>Liberar para a equipe</h2><div class="row"><label>Quem fez a escala<input id="made" value="${esc(S.made)}"></label><label>Quem libera<input id="rel" value="${esc(S.released)}"></label></div><button class="pri cheio" data-act="pub">Liberar para a equipe</button></div>`,
  opcoes:`<div class="card painel"><h2>Opções desta escala</h2><p class="mut">A escala é montada sozinha só na primeira vez. O que você mudar fica como você deixou.</p><div class="row"><label>Sugerir de novo a partir de<input type="date" id="from" min="${P0}" max="${P1}" value="${S.lock}"></label><button data-act="gen">Gerar de novo</button></div><button class="perigo cheio" data-act="excluir">Excluir esta escala</button></div>`};
 const bloco=(attr,nome,d,extra='')=>`<button ${attr} ${extra}><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>${nome}</button>`;
 const aba=k=>`class="${painel===k?'on':''}" aria-expanded="${painel===k}"`;
 return`<div class="topo-escala">${monthBar()}
 <div class="seg" role="group" aria-label="Como ver a escala"><button class="${view==='grade'?'on':''}" data-view="grade">Grade do mês</button><button class="${view==='dia'?'on':''}" data-view="dia">Por dia</button></div>
 <div class="acoes" id="acoes">${bloco('data-act="ausencia"','Folga ou falta',ICONES_DE_ACAO.folga)}${bloco('data-painel="liberar"','Liberar',ICONES_DE_ACAO.liberar,aba('liberar'))}${bloco('data-act="exportar"','Imprimir',ICONES_DE_ACAO.imprimir)}${bloco('data-painel="opcoes"','Opções',ICONES_DE_ACAO.opcoes,aba('opcoes'))}</div></div>
 ${paineis[painel]||''}
 ${msg?`<p class="warn">${esc(msg)}</p>`:''}
 <div class="card escala"><div class="titulo"><h2>Escala ${7-S.cfg.off}x${S.cfg.off}</h2><button class="pilula ${bad?'bad':''}" data-tab="Alertas">${bad} problema(s) · ${al.length-bad} aviso(s)</button></div>${body}
 <details class="legenda"><summary>Como ler e editar a escala</summary><p class="mut">Casa colorida em branco = horário principal da pessoa · número = outro horário · + = hora extra · * = saída ajustada · X = folga · borda escura = ajuste manual · borda vermelha = problema. Toque em um nome ou casa para marcar folga, falta, atestado ou férias, mudar o horário ou trocar duas pessoas.</p></details></div>
 <p class="mut situacao">${situacao}</p>
 ${vAusencias()}`;
}
function excluirEscala(){
 const publicada=S.pub;
 (S.excluidas??=[]).push(P0);S.importados=S.importados?.filter(k=>k!==P0);if(S.importada===P0)delete S.importada;
 Object.assign(S,{plan:{},lock:P0,changed:[],pub:null});msg='';save();render();
 if(publicada)coord('/escala-api/publicar',{metodo:'POST',corpo:{publicado:paraPublicar()}}).catch(e=>aviso('A equipe ainda vê a escala antiga: '+e.message));
}
function vEquipe(){
 return`<div class="card"><div class="titulo"><h2>Equipe · ${S.emps.filter(e=>!e.end).length}</h2></div><p><button class="pri cheio" data-start="new">+ Adicionar pessoa</button></p>
 <div class="list">${S.emps.map(cartaoDePessoa).join('')}</div></div>${msg?`<p class="warn">${esc(msg)}</p>`:''}${vDomingos()}`;
}
/* entrada e saída digitadas viram [entrada, duração em minutos] */
const deHoras=(a,b)=>[a,(hm(b)-hm(a)+1440)%1440||1440];
const igual=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const nomeRepetido=(nome,id)=>S.emps.some(x=>x.id!==id&&x.name.toLowerCase()===nome.toLowerCase());
const camposDeTurno=(g,t)=>`<label>Turno<select name="g">${opts(SN,g)}</select></label><label>Entrada<input type="time" name="de" required value="${t}"></label>`;
const horaDoRascunho=p=>Array.isArray(p.t)?p.t[0]:p.t;
function alertBox(t){const d=document.createElement('p');d.className='bad';d.textContent=t;$('#dlg form').prepend(d)}
function vImportar(){
 csv??=Object.keys(S.hist).length?toCSV(S.hist):'';
 return`${vPrimeira()}${vFoto()}<div class="card"><h2>Importar uma escala pronta</h2><p class="mut">Cole da planilha ou envie um CSV. A primeira linha tem Nome, Turno e as datas; cada linha seguinte é uma pessoa. Turno: M, I, T ou N. Em branco = trabalhou; X = folga; número = hora de entrada; - = ainda não estava na equipe.</p>
 <div class="row"><label>Arquivo CSV<input type="file" id="file" accept=".csv,.txt"></label></div>
 <textarea id="csv" aria-label="Escala em CSV" placeholder="Nome;Turno;16/11;17/11;18/11&#10;Maria;M;;;X&#10;Paulo;T;X;;">${esc(csv)}</textarea><div class="row"><button class="pri" data-act="read">Analisar</button></div>${msg?`<p class="bad">${esc(msg)}</p>`:''}
 ${imported?`<div class="scroll"><table><tr><th class="n">Nome</th><th>Último turno</th><th>Dias seguidos no fim</th><th>Entrada habitual</th><th>Último domingo folgado</th></tr>${imported.people.map(p=>{const x=extract(p,imported.dates);return`<tr><td class="n">${esc(p.name)}</td><td>${x.last}</td><td>${x.run}</td><td>${x.usual}</td><td>${x.sun}</td></tr>`}).join('')}</table></div>${imported.partes?`<p>Duas escalas juntas: ${imported.partes.map(([a,b])=>`<b>${br(a)} a ${br(b)}</b>`).join(' e ')}.</p>${imported.so.length?`<p class="warn">Só aparecem em uma delas: ${esc(imported.so.join(', '))}. Se for a mesma pessoa com nome escrito diferente, corrija o nome.</p>`:''}<div class="row"><button data-act="descartar">Descartar as duas</button></div>`:'<p class="mut">Tem também a anterior ou a seguinte?</p><div class="row"><button data-act="outra">Adicionar outra escala</button></div>'}${vCorteDaImportacao()}<div class="row"><button class="pri" data-act="use">${usoDaImportacao()==='vigente'?'Está certo, abrir para ajustar':'Está certo, usar e gerar'}</button></div>`:''}</div>`;
}
let corteImportado=0,usoImportado='',primeira2=null;
/* duas escalas (anterior e atual, ou atual e próxima) viram uma só, na ordem das datas */
function juntar(a,b){
 if(a.dates[0]>b.dates[0])[a,b]=[b,a];
 const fimA=a.dates.at(-1);
 if(fimA>=b.dates[0])throw'As duas escalas têm dias repetidos. Envie uma que comece logo depois da outra.';
 if(add(fimA,1)!==b.dates[0])throw`Faltam dias entre ${br(fimA)} e ${br(b.dates[0])}. Envie a escala que vem logo depois (ou antes).`;
 const chave=n=>n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 const antes=new Map(a.people.map(p=>[chave(p.name),p])),fora=p=>Array(p.dates.length).fill('-'),saiu={},entradas={...a.entradas},so=[];
 const people=b.people.map(p=>{const q=antes.get(chave(p.name));antes.delete(chave(p.name));
  if(!q)so.push(p.name);else if(entradas[q.name]&&q.name!==p.name)entradas[p.name]=entradas[q.name];
  return{name:p.name,g:p.g,c:[...(q?q.c:fora(a)),...p.c]}});
 for(const p of antes.values()){so.push(p.name);saiu[p.name]=b.dates[0];people.push({name:p.name,g:p.g,c:[...p.c,...fora(b)]})}
 return{dates:[...a.dates,...b.dates],people,turnos:{...a.turnos,...b.turnos},entradas:{...entradas,...b.entradas},saiu,so,partes:[[a.dates[0],fimA],[b.dates[0],b.dates.at(-1)]]};
}
const receberImportada=p=>primeira2?juntar(primeira2,p):p;
const vPrimeira=()=>primeira2&&!imported?`<div class="card"><p><b>1ª escala guardada: ${br(primeira2.dates[0])} a ${br(primeira2.dates.at(-1))}.</b> Agora envie a outra (foto, PDF ou planilha).</p><div class="row"><button data-act="descartar">Descartar a 1ª</button></div></div>`:'';
const usoDaImportacao=()=>usoImportado||(imported.dates.at(-1)>=hojeLocal()?'vigente':'anterior');
function vCorteDaImportacao(){
 const fim=imported.dates.at(-1),c=corteImportado||corteDaAnterior(imported.dates),[a,b]=periodos(fim,c,0),[x,y]=periodos(fim,c,1);
 const uso=usoDaImportacao();
 return`<p>Escala lida: <b>${br(imported.dates[0])} a ${br(fim)}</b>.</p><p class="mut">O que é esta escala?</p>${[['vigente','A que está valendo: abrir e ajustar'],['anterior','A anterior: criar a próxima']].map(([v,t])=>`<label class="opcao"><input type="radio" name="uso" data-uso value="${v}"${v===uso?' checked':''}><span>${t}</span></label>`).join('')}<div class="row"><label>O mês da escala vai<select data-corte-imp>${opcoesDeCorte(c)}</select></label></div>${uso==='vigente'?'<p>Ela entra como está. Os erros aparecem em vermelho e você ajusta no app.</p>':`<p>Próxima escala: <b>${br(a)} a ${br(b)}</b>. Depois: ${br(x)} a ${br(y)}, e assim por diante.</p>`}`;
}
let comeco='';
function vComeco(){
 const voltar='<div class="row"><button data-comeco="">‹ Voltar</button></div>';
 if(comeco==='importar')return voltar+vImportar();
 if(comeco!=='cadastrar')return`<div class="card entrada"><h2>Vamos montar a sua escala</h2><p class="mut">Como você quer começar?</p><div class="col"><button class="pri" data-comeco="importar">Importar uma escala pronta</button><button data-comeco="cadastrar">Cadastrar os funcionários</button></div></div>`;
 const R=S.rascunho??=[],[ini,fim]=primeira(),erro=erroDoPeriodo(ini,fim);
 return voltar+`<div class="card"><h2>Quando começa e termina a escala</h2><div class="row"><label>Começa em<input type="date" data-inicio value="${ini}"></label><label>Termina em<input type="date" data-fim value="${fim}"></label></div>${erro?`<p class="bad">${erro}</p>`:`<p class="mut">A seguinte vai de ${br(periodos(add(ini,-1),diaDeCorte(add(fim,1)),1)[0])} a ${br(periodos(add(ini,-1),diaDeCorte(add(fim,1)),1)[1])}, e assim por diante.</p>`}</div>
 <div class="card"><h2>Funcionários e horários</h2><form id="f-novo" class="row">${'<label>Nome<input name="name" required maxlength="40" autocomplete="off"></label>'}${camposDeTurno('M',S.cfg.time.M[0])}<button>Adicionar</button></form>
 <p class="mut">A saída é calculada sozinha. Para mudar a saída ou ter mais de um horário: depois, em Equipe › Editar.</p>
 <div class="list">${R.map((p,i)=>`<div><span><b>${esc(p.name)}</b><br><span class="mut">${SN[p.g]} · entra ${esc(horaDoRascunho(p))}</span></span><button data-tirar="${i}">Tirar</button></div>`).join('')||'<p class="mut">Ninguém ainda.</p>'}</div>
 <div class="row"><button class="pri" data-act="criar" ${R.length&&!erro?'':'disabled'}>Gerar a primeira escala</button></div></div>`;
}
/* datas da primeira escala quando não há anterior */
function primeira(){
 const ini=S.inicio||periodos(add(iso(new Date()),-1),corte(),1)[0];
 return[ini,S.fim||add(noCorte(ini,dt(ini).getUTCDate(),1),-1)];
}
function erroDoPeriodo(ini,fim){
 const n=fim<ini?0:range(ini,fim).length;
 if(n<7||n>31)return'A escala precisa ter de 7 a 31 dias.';
 return periodos(add(ini,-1),diaDeCorte(add(fim,1)),0)[1]===fim?'':'Termine até o dia 27 ou no último dia do mês.';
}
function criarEquipe(){
 const[ini,fim]=primeira(),antes=add(ini,-1);if(erroDoPeriodo(ini,fim))return;
 S.cfg.corte=diaDeCorte(add(fim,1));delete S.fim;S.old=[antes,antes];periodo();S.hist={};
 S.emps=S.rascunho.map((p,i)=>{return{id:'p'+i,name:p.name,g:p.g,hs:[{g:p.g,t:horaDoRascunho(p)}],start:ini,end:null}});
 S.aus=[];
 S.n=S.emps.length+1;S.rascunho=[];delete S.inicio;refazerPeriodos();save();tab='Escala';msg='';render();tourNaPrimeiraVez();
}
function vAlertas(){
 const al=alerts(),pend=S.emps.filter(e=>!e.start);
 return`${vSugestoes(al.some(a=>a.bad))}<div class="card"><h2>Problemas e avisos</h2><ul>${al.map(a=>`<li class="${a.bad?'bad':'warn'}">${a.bad?'Problema':'Aviso'} · ${esc(a.t)}</li>`).join('')||'<li>Nenhum.</li>'}</ul></div>
 <div class="card"><h2>Dicas</h2><ul>${pend.length?`<li>${pend.length} contratação(ões) sem data de início: ainda não entram na escala.</li>`:''}<li>Um turno com 2 pessoas fica com 1 durante cada intervalo de 1h. Combinem os horários de intervalo.</li><li>Horários, folgas e mínimos são definidos na aba Regras. Confirme com o RH.</li></ul></div>
`;
}
function vRegras(){
 const lei=jornadaDaLei(P0),tempo=q=>S.cfg.jornada?.[q]?emHoras(S.cfg.jornada[q]):'';
 return`<div class="card"><h2>Regras da sua equipe</h2><p class="mut">Ajuste ao seu local de trabalho. A escala só muda se você tocar em Gerar de novo.</p>
 <div class="row"><label>O mês da escala vai<select data-corte>${opcoesDeCorte(corte())}</select></label>${P1>=VIRADA_42?'':`<label>Escala<select data-off>${opts({1:'6x1 (1 folga por semana)',2:'5x2 (2 folgas por semana)'},String(S.cfg.off))}</select></label>`}<label>Máx. dias seguidos<input type="number" min="1" max="6" data-max value="${S.cfg.max}"></label><label>Descanso entre turnos (horas)<input type="number" min="8" max="24" data-rest value="${S.cfg.rest}"></label></div></div>
 <div class="card"><h2>Jornada</h2><p class="mut">${lei?`5x2 automática (EC 141/2026): ${P0>=VIRADA_40?'40':'42'}h por semana, com 1h de intervalo. `:''}Você informa a entrada e a saída é calculada; dá para mudar a saída em Equipe › Editar ou tocando no dia. Confirme com o RH; se a empresa dividir as horas de outro jeito, digite o tempo no local (horas:minutos). Em branco = automático.</p>
 <div class="row">${[['dia','De dia'],['noite','À noite (entrada a partir das 21h)']].map(([q,t])=>`<label>${t}<input data-jornada="${q}" inputmode="numeric" maxlength="5" placeholder="${emHoras(duracao(q==='dia'?'07:00':'23:00'))}" value="${tempo(q)}"></label>`).join('')}</div></div>
 <div class="card" id="regra-domingo"><h2>O domingo de folga conta como?</h2><div class="escolha" role="group">${[[true,'Folga a mais'],[false,'Uma das folgas da semana']].map(([v,t])=>`<button data-domextra="${v?1:0}" aria-pressed="${domingoExtra()===v}">${t}</button>`).join('')}</div><p class="mut">${domingoExtra()?`Na semana do domingo de folga a pessoa tem ${S.cfg.off+1} folgas.`:`Toda semana tem ${S.cfg.off} folga(s), com ou sem o domingo.`}</p></div>
 ${Object.keys(SN).map(g=>`<div class="card"><h2>${SN[g]}</h2><div class="row"><label>Entrada<input type="time" data-time="${g}" value="${S.cfg.time[g][0]}"></label><span class="mut">sai ${fm(hm(S.cfg.time[g][0])+duracao(S.cfg.time[g][0],P0,g))}</span>${g==='I'?'':`<label>Mínimo de pessoas<input type="number" min="0" max="9" data-min="${g}" value="${S.cfg.min[g]}"></label>`}</div></div>`).join('')}
 <div class="card pilha"><div class="pilha"><button class="pri" data-act="rules">Gerar de novo com estas regras</button><button data-act="reset">Apagar tudo e começar de novo</button></div></div>`;
}
const SITUACAO={W:'Trabalha',X:'Folga',FA:'Falta',AT:'Atestado',FE:'Férias',FN:'Folga de Natal',FAN:'Folga de Ano Novo',FF:'Folga feriado',AB:'Abono',JE:'Justiça Eleitoral',CB:'Compensa banco'};
const quantos=(g,d)=>S.emps.filter(x=>{const c=S.plan[x.id]?.[d];return c&&active(x,d)&&!training(x,d)&&!isOff(c)&&turnoDe(x,c)===g}).length;
/* monta a casa guardando só o que é diferente do normal da pessoa */
function casa(e,cod,g,h,x,man,f){
 if(cod!=='W')return{c:cod,man};
 const c={c:'W',man};if(g!==e.g)c.s=g;if(h&&h!==entrada(e,g))c.h=h;if(x)c.x=x;if(f)c.f=f;return c;
}
const mudou=()=>{dropLater();S.changed=[];if(S.pub)S.pub.stale=true;save()};
/* o que a troca quebraria: null = descanso insuficiente; número = dias seguidos que a pessoa faria */
function seguidosCom(x,d,nova,folgaEm){
 const r=S.plan[x.id],a=r[d],b=folgaEm&&r[folgaEm];r[d]=nova;if(folgaEm)r[folgaEm]={c:'X'};
 const t=worked(x,d,S.plan),p=worked(x,add(d,-1),S.plan),n=worked(x,add(d,1),S.plan);
 let seguidos=1;for(let i=add(d,-1);seguidos<15&&worked(x,i,S.plan);i=add(i,-1))seguidos++;for(let i=add(d,1);seguidos<15&&i<=P1&&worked(x,i,S.plan);i=add(i,1))seguidos++;
 r[d]=a;if(folgaEm)r[folgaEm]=b;
 return(p&&rest(p,t)<S.cfg.rest*60)||(n&&rest(t,n)<S.cfg.rest*60)?null:seguidos;
}
/* quem pode cobrir um turno que ficou abaixo do mínimo; o descanso entre turnos nunca é quebrado */
function sugestoes(fora,d,g){
 const out=[],man='cobre '+fora.name,hoje=iso(new Date());
 const limite=n=>n!==null&&n<=6;
 const alerta=n=>n>S.cfg.max?` (atenção: ${n} dias seguidos)`:'';
 for(const x of S.emps){
  const c=S.plan[x.id]?.[d];if(x===fora||!c||!active(x,d)||training(x,d)||!pode(x,g))continue;
  const nova=casa(x,'W',g,null,0,man);
  if(!isOff(c)){const de=turnoDe(x,c),n=seguidosCom(x,d,nova);
   if(de!==g&&quantos(de,d)>S.cfg.min[de]&&limite(n))out.push({nota:1+(n>S.cfg.max?5:0),t:`${x.name} passa de ${SN[de]} para ${SN[g]} neste dia${alerta(n)}`,muda:[[x.id,d,nova]]});continue}
  if(!['X','D'].includes(c.c)||c.man||c.rd)continue; /* domingo de direito não é chamado */
  /* dia para devolver a folga: perto, ainda não passado e sem desfalcar o turno */
  const perto=range(add(d,-6),add(d,7)).filter(o=>{const y=S.plan[x.id]?.[o];return o!==d&&o>=P0&&o<=P1&&(o>d||o>=hoje)&&y&&!isOff(y)&&!y.man&&quantos(turnoDe(x,y),o)>S.cfg.min[turnoDe(x,y)]})
   .sort((a,b)=>(wk(a)!==wk(d))-(wk(b)!==wk(d))||(a<d)-(b<d));
  let outro='',n=seguidosCom(x,d,nova);
  for(const o of perto){const m=seguidosCom(x,d,nova,o);if(limite(m)&&(!outro||m<n)){outro=o;n=m;if(m<=S.cfg.max)break}}
  if(!limite(n))continue;
  out.push({nota:(x.g===g?0:2)+(outro?0:3)+(n>S.cfg.max?5:0),t:`Chamar ${x.name} (estava de folga)${outro?` e dar a folga em ${WD[dow(outro)]} ${br(outro)}`:', ficando sem compensar a folga'}${alerta(n)}`,muda:[[x.id,d,nova],...(outro?[[x.id,outro,{c:'X',man:'compensa '+br(d)}]]:[])]});
 }
 return out.sort((a,b)=>a.nota-b.nota).slice(0,3);
}
/* uma janela por dia que ficou com gente de menos */
function sugerir(faltas){
 const f=faltas.shift();if(!f){render();return}
 const[d,g,fora]=f;if(quantos(g,d)>=S.cfg.min[g])return sugerir(faltas);
 const op=sugestoes(fora,d,g),titulo=`<h2>${SN[g]} · ${WD[dow(d)]} ${br(d)}</h2><p>Sem ${esc(fora.name)}, o turno fica com <b>${quantos(g,d)}</b> (mínimo ${S.cfg.min[g]}).</p>`;
 const seguir=()=>setTimeout(()=>sugerir(faltas),0);
 if(!op.length){modal(titulo+'<p class="warn">Não achei ninguém com esse horário que possa cobrir sem quebrar o descanso entre turnos ou passar de 6 dias seguidos. Ajuste à mão.</p>');$('#dlg').addEventListener('close',seguir,{once:true});return}
 modal(titulo+`<p><b>Sugiro ajustar assim:</b></p>${op.map((o,i)=>`<label class="opcao"><input type="radio" name="o" value="${i}" ${i?'':'checked'}><span>${esc(o.t)}</span></label>`).join('')}<p class="mut">Confirmar aplica a escolhida. Cancelar deixa como está.</p>`,fd=>{
  for(const[id,dia,c]of op[+fd.get('o')].muda)S.plan[id][dia]=c;mudou()});
 $('#dlg').addEventListener('close',()=>{render();seguir()},{once:true});
}
function render(){
 if(MODO!=='coord')return;
 if(!S.emps.length){$('#nav').innerHTML='';$('#app').innerHTML=vComeco();return}
 $('#nav').innerHTML=menuDeBaixo();
 const rolado=$('#app .escala .scroll')?.scrollLeft;
 $('#app').innerHTML=(EM_MAIS.includes(tab)?voltarAoMais():'')+{Hoje:vHoje,Escala:vEscala,Equipe:vEquipe,Relatórios:vRelatorios,Mais:vMais,Importar:vImportar,Alertas:vAlertas,Regras:vRegras}[tab]();
 const grade=$('#app .escala .scroll'),hj=grade?.querySelector('th.hoje');
 if(grade)grade.scrollLeft=rolado??(hj?hj.offsetLeft-grade.querySelector('th.n').offsetWidth-4:0);
 tourMarcar();
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(MODO!=='coord'||!b||b.closest('dialog')||b.closest('header'))return;const x=b.dataset;
 if(x.month){go(month+ +x.month);render()}
 else if('now'in x){go(0);render()}
 else if(x.tab){if(month<0&&x.tab!=='Escala'||x.tab==='Hoje'&&month)go(0);tab=x.tab;msg='';painel='';render();scrollTo(0,0)}
 else if(x.act==='whats')compartilharDia();
 else if(x.act==='csv')baixarRelatorio();
 else if(x.painel){painel=painel===x.painel?'':x.painel;render()}
 else if(x.view){view=x.view;render()}
 else if(x.day){const n=add(day,+x.day);if(n>=P0&&n<=P1)day=n;render()}
 else if(x.cell)cellModal(...x.cell.split('|'));
 else if('comeco'in x){comeco=x.comeco;msg='';imported=primeira2=null;render()}
 else if(x.tirar){S.rascunho.splice(+x.tirar,1);save();render()}
 else if(x.act==='criar')criarEquipe();
 else if(x.edit)editarPessoa(x.edit);
 else if(x.dom)mudarDomingo(...x.dom.split('|'));
 else if(x.domextra){S.cfg.domExtra=x.domextra==='1';mudou();render()}
 else if(x.act==='tour')tour();
 else if(x.act==='sugerir')procurarAjustes();
 else if(x.act==='aplicar')aplicarSugestoes();
 else if(x.act==='desfazer')desfazerSugestoes();
 else if(x.act==='fechar-sugestoes'){proposta=null;render()}
 else if(x.tiraus)removerAusencia(+x.tiraus);
 else if(x.act==='ausencia')ausencia();
 else if(x.act==='exportar')exportar();
 else if(x.start)personForm(x.start);
 else if(x.fire){const e=S.emps.find(a=>a.id===x.fire);modal(`<h2>Desligar ${esc(e.name)}</h2><label>A partir de<input type="date" name="d" required min="${P0}" max="${P1}" value="${S.lock}"></label><p class="mut">O acesso é cortado agora. O histórico fica.</p>`,f=>{
   const d=f.get('d');cortarAcesso(e.id);S.aus=S.aus.filter(a=>a.e!==e.id);if(!e.start)S.emps=S.emps.filter(a=>a!==e);else{e.end=d>e.start?d:e.start;for(const m of[S,...Object.values(S.months)])for(const dd of Object.keys(m.plan[e.id]||{}))if(dd>=e.end)delete m.plan[e.id][dd]}mudou();msg=`${e.name} desligado. Veja em Alertas se algum turno ficou com gente de menos.`;render()})}
 else if(x.access)criarAcesso(S.emps.find(a=>a.id===x.access));
 else if(x.act==='outra'){primeira2=imported;imported=null;csv='';msg='';limparFoto();render();scrollTo(0,0)}
 else if(x.act==='descartar'){imported=primeira2=null;csv='';msg='';limparFoto();render()}
 else if(x.act==='excluir')modal(`<h2>Excluir a escala de ${br(P0)} a ${br(P1)}?</h2><p>Os dias e ajustes deste mês são apagados${S.pub?' e a equipe deixa de ver':''}. A equipe, as regras e os acessos continuam.</p>`,excluirEscala);
 else if(x.act==='nova'){S.excluidas=S.excluidas.filter(k=>k!==P0);S.lock=P0;generate(P0);S.changed=[];msg='';save();render()}
 else if(x.act==='gen'){const f=$('#from').value||P0;S.lock=f;painel='';msg=`Recalculado a partir de ${br(f)}: ${generate(f)} casa(s) mudaram.`;render()}
 else if(x.act==='rules')modal('<p>Gerar a escala deste mês de novo com as regras atuais? Os ajustes feitos à mão são mantidos.</p>',()=>{S.lock=P0;msg=`${generate(P0)} casa(s) mudaram.`;tab='Escala';render()});
 else if(x.act==='pub'){const made=$('#made').value.trim(),rel=$('#rel').value.trim();if(!made||!rel)return modal('<p>Preencha quem fez e quem libera.</p>');
   const bad=alerts().filter(a=>a.bad).length;modal(`<h2>Liberar escala?</h2><p class="${bad?'bad':''}">${bad?bad+' problema(s) em aberto. Veja a aba Alertas.':'Sem problemas em aberto.'}</p>`,()=>{S.made=made;S.released=rel;painel='';S.pub={made,released:rel,plan:JSON.parse(JSON.stringify(S.plan))};save();render();liberar()})}
 else if(x.act==='read'){csv=$('#csv').value;try{imported=receberImportada(parseCSV(csv));corteImportado=0;usoImportado='';msg=''}catch(e){imported=null;msg=String(e)}render()}
 else if(x.act==='use'){const usar=()=>{
    const dd=imported.dates,uso=usoDaImportacao();cortarTodos();Object.assign(S.cfg.time,imported.turnos||{});S.old=[dd[0],dd.at(-1)];periodo();const ini=add(dd.at(-1),1);S.cfg.corte=corteImportado||corteDaAnterior(dd);S.hist={};
    S.emps=imported.people.map((p,i)=>{S.hist[p.name]={g:p.g,c:p.c};const freq={};
     p.c.forEach(v=>{if(v&&!isNaN(v))freq[v]=(freq[v]||0)+1});const usual=Object.entries(freq).sort((a,b)=>b[1]-a[1])[0];
     const t=usual&&usual[1]*2>p.c.filter(v=>!v||v==='I'||!isNaN(v)).length?fm(usual[0]*60):imported.entradas?.[p.name]||S.cfg.time[p.g][0];
     return{id:'p'+i,name:p.name,g:p.g,hs:[{g:p.g,t}],start:ini,end:imported.saiu?.[p.name]||null}});S.n=S.emps.length+1;
    let aviso;
    if(uso==='vigente'){aviso=usarVigente(dd,imported.people,hojeLocal());view='grade'}
    else{S.aus=[];aviso=feriasDoHistorico();
     refazerPeriodos();if(S.cfg.off!==2&&P1>=VIRADA_42){S.cfg.off=2;refazerPeriodos()}}
    save();tab='Escala';msg=aviso;comeco='';primeira2=null;limparFoto();render();setTimeout(tourNaPrimeiraVez,0)};
  S.emps.length?modal('<p>A equipe e a escala atuais serão substituídas pelas que você importou.</p>',usar):usar()}
 else if(x.act==='reset')modal('<p>Apagar a equipe, a escala e os acessos dos colaboradores?</p>',()=>{cortarTodos();month=0;S=vazio();periodo();[P0,P1]=bounds(0);day=P0;imported=csv=primeira2=null;limparFoto();comeco='';save();render()});
});
document.addEventListener('submit',ev=>{
 const f=ev.target;if(f.id!=='f-novo'||MODO!=='coord')return;ev.preventDefault();
 const d=new FormData(f),name=d.get('name').trim(),R=S.rascunho;
 if(!name||R.some(p=>p.name.toLowerCase()===name.toLowerCase()))return modal('<p>Já existe alguém com esse nome. Use nome e sobrenome.</p>');
 R.push({name,g:d.get('g'),t:d.get('de')});save();render();$('#f-novo [name=name]').focus();
});
document.addEventListener('change',ev=>{
 if(MODO!=='coord')return;
 const t=ev.target,x=t.dataset;
 if(t.closest('dialog'))return;
 if(t.name==='g'&&t.form?.id==='f-novo')t.form.de.value=S.cfg.time[t.value][0];
 else if('jornada'in x){const q=x.jornada,m=t.value.trim().match(/^(\d{1,2})(?:[:h](\d{2}))?$/),v=m?+m[1]*60+ +(m[2]||0):0;
  S.cfg.jornada??={};if(v>=240&&v<=840)S.cfg.jornada[q]=v;else delete S.cfg.jornada[q];save();render()}
 else if('inicio'in x&&t.value){S.inicio=t.value;delete S.fim;save();render()}
 else if('fim'in x&&t.value){S.inicio=primeira()[0];S.fim=t.value;save();render()}
 else if(t.id==='day'){day=t.value;render()}
 else if(t.id==='made'){S.made=t.value;save()}else if(t.id==='rel'){S.released=t.value;save()}
 else if('corteImp'in x){corteImportado=+t.value;render()}
 else if('uso'in x){usoImportado=t.value;render()}
 else if(t.id==='file'&&t.files[0])t.files[0].text().then(s=>{csv=s;imported=null;render()});
 else if('corte'in x){const v=+t.value,[a,b]=periodos(S.old[1],v,0);let sim=false;
  modal(`<h2>Mudar o mês da escala?</h2><p>A próxima escala passa a ir de <b>${br(a)}</b> a <b>${br(b)}</b>. ${S.importada?'<b class="bad">A escala que você importou será substituída.</b> ':''}Os ajustes feitos à mão são refeitos, e a equipe só vê a mudança quando você liberar de novo.</p>`,()=>{sim=true;S.cfg.corte=v;refazerPeriodos();save()});
  $('#dlg').addEventListener('close',()=>{if(!sim)t.value=String(corte());else render()},{once:true})}
 else if(x.min){S.cfg.min[x.min]=Math.max(0,+t.value);save()}
 else if('max'in x){S.cfg.max=Math.min(6,Math.max(1,+t.value));save()}
 else if(x.time&&t.value){const antes=S.cfg.time[x.time][0];S.cfg.time[x.time][0]=t.value;for(const e of S.emps)for(const h of e.hs||[])if(h.g===x.time&&h.t===antes)h.t=t.value;save();render()}
 else if('off'in x){S.cfg.off=+t.value===1?1:2;S.cfg.max=Math.min(6,S.cfg.off===1?6:S.cfg.max);save();render()}
 else if('rest'in x){S.cfg.rest=Math.min(24,Math.max(8,+t.value||11));save()}
});
/* escala guardada por uma versão anterior: refaz o mês com as regras novas, sem apagar ajustes feitos à mão */
function atualizarAntiga(){
 const ferias=feriasDoHistorico();
 for(const k of Object.keys(S.months))if(k!==P0&&!temAjuste(S.months[k])&&!S.months[k].pub&&!S.importados?.includes(k))delete S.months[k];
 for(const r of Object.values(S.plan))for(const d of Object.keys(r))if(!r[d].man)r[d]={c:'W'};
 generate(P0);S.changed=[];save();
 msg=['A escala foi refeita com as regras novas (5x2, saída calculada e só os horários de cada pessoa). Confira os horários em Equipe › Editar.',ferias].filter(Boolean).join(' ');
}
function iniciarCoordenador(dados){
 S=dados;month=0;comeco='';
 if(S?.hist&&Object.keys(S.hist).join()===NOMES_DE_EXEMPLO&&!Object.keys(AC).length)S=null; /* era só o exemplo */
 if(!S?.old){S=vazio();periodo();[P0,P1]=bounds(0);day=P0}
 else{delete S.users;periodo();[P0,P1]=bounds(0);day=P0;const m=S.months[P0];if(m)Object.assign(S,{plan:m.plan,lock:m.lock,changed:m.changed,pub:m.pub})}
 tab='Hoje';msg='';
 if(normalizar()&&S.emps.length)atualizarAntiga();
 if(msg)tab='Escala'; /* aviso importante aparece onde se ajusta */
 csv=imported=primeira2=null;limparFoto();const h=iso(new Date());if(h>=P0&&h<=P1)day=h;
 render();
}
