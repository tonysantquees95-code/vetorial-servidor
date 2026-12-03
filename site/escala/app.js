let P0,P1,month=0,OLD=[];
const iso=d=>d.toISOString().slice(0,10),dt=s=>new Date(s+'T12:00:00Z'),add=(s,n)=>{const d=dt(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)};
const range=(a,b)=>{const r=[];for(let d=a;d<=b;d=add(d,1))r.push(d);return r};
const dow=s=>dt(s).getUTCDay(),WD=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'],br=s=>s.slice(8)+'/'+s.slice(5,7),wk=s=>add(s,-((dow(s)+6)%7));
const SN={M:'Manhã',I:'Intermediário',T:'Tarde',N:'Noite'},OFF=['X','D','FF','FFA','FE','JE','AB','CB'];
const hm=t=>{const[h,m]=t.split(':').map(Number);return h*60+m},fm=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const $=s=>document.querySelector(s);

/* ---------- escala anterior (equipe de exemplo, nomes inventados) ---------- */
const inicioDoMes=()=>{const d=new Date(),m=new Date(Date.UTC(d.getFullYear(),d.getMonth(),1,12));return iso(m)};
function exemplo(){
 const a=inicioDoMes(),f=dt(a);f.setUTCMonth(f.getUTCMonth()+1);const dias=range(a,add(iso(f),-1)),h={};
 [['Ana','M'],['Bruno','M'],['Carla','M'],['Diego','I'],['Elisa','T'],['Fábio','T'],['Gabi','T'],['Hugo','N'],['Íris','N'],['João','N']].forEach(([n,g],k)=>{h[n]={g,c:dias.map((_,i)=>(i+k)%7===6?'X':'')}});
 return{old:[dias[0],dias.at(-1)],hist:h};
}
const toCSV=h=>['Nome;Turno;'+OLD.map(br).join(';'),...Object.entries(h).map(([n,r])=>[n,r.g,...r.c].join(';'))].join('\n');
function periodo(){OLD=range(...S.old)}

/* ---------- estado ---------- */
function fresh(){
 const x=exemplo(),ini=add(x.old[1],1);
 const emps=Object.keys(x.hist).map((n,i)=>({id:'e'+i,name:n,g:x.hist[n].g,start:ini,end:null}));
 return{old:x.old,months:{},emps,hist:x.hist,plan:{},lock:ini,manual:[],made:'',released:'',pub:null,users:{},n:20,
 cfg:{off:2,rest:11,min:{M:2,I:0,T:2,N:2},max:5,time:{M:['07:00',564],I:['11:00',564],T:['15:00',564],N:['23:00',520]}}};
}
const KEY='escala-teste-2';let S;
try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){}
const save=()=>{if(month>=0&&S.months)S.months[P0]={plan:S.plan,lock:S.lock,changed:S.changed,pub:S.pub};try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};

/* ---------- motor de regras ---------- */
const active=(e,d)=>e.start&&d>=e.start&&(!e.end||d<e.end);
const training=(e,d)=>e.train&&d<=e.train.until;
const isOff=c=>!c||OFF.includes(c.c)||c.c==='FA';
/* turno trabalhado em um dia: [início, duração] em minutos, ou null */
function worked(e,d,plan){
 const saved=d<P0?Object.values(S.months||{}).find(m=>m.plan[e.id]?.[d]):null;
 if(saved)plan=saved.plan;
 if(d>=P0||saved){const c=plan[e.id]?.[d];if(!c||isOff(c))return null;const[t,du]=S.cfg.time[c.s||e.g];return[hm(t),du]}
 const h=S.hist[e.name],i=OLD.indexOf(d);if(!h||i<0)return null;const v=h.c[i];
 if(v&&isNaN(v))return null;return[v?v*60:hm(S.cfg.time[h.g][0]),S.cfg.time[h.g][1]];
}
const rest=(a,b)=>1440+b[0]-(a[0]+a[1]);
function tail(e,before){let n=0,d=add(before,-1);while(n<14&&worked(e,d,S.plan)){n++;d=add(d,-1)}return n}
function need(e,days){ /* folgas exigidas na semana */
 const av=days.filter(d=>active(e,d)&&S.plan0?.[e.id]?.[d]?.c!=='FE').length;
 const known=d=>(S.hist[e.name]&&OLD.includes(d))||Object.values(S.months||{}).some(m=>m.plan[e.id]?.[d]);
 const w=wk(days[0]),before=w<days[0]?range(w,add(days[0],-1)).filter(d=>d<P0&&known(d)&&!worked(e,d,{})).length:0;
 if(days[0]===P0&&before)return Math.max(0,Math.min(av,S.cfg.off-before));
 return Math.round(S.cfg.off*av/7);
}
function weeks(){const m={};for(const d of range(P0,P1))(m[wk(d)]??=[]).push(d);return Object.values(m)}
let seed=7,semente=7;const rnd=()=>(seed=(seed*48271)%2147483647)/2147483647;

function optimize(plan,ids,from,prev){
 const days=range(P0,P1),emps=S.emps.filter(e=>e.start),tails={},units=[];
 for(const e of emps)tails[e.id]=tail(e,P0);
 for(const e of emps.filter(e=>ids.includes(e.id)))for(const w of weeks()){
  const free=w.filter(d=>d>=from&&active(e,d)&&!plan[e.id][d].fix);
  const have=w.filter(d=>plan[e.id][d]&&(plan[e.id][d].fix||d<from)&&['X','D','FF'].includes(plan[e.id][d].c)).length;
  const k=Math.max(0,Math.min(free.length,need(e,w)-have));
  const pool=[...free].sort(()=>rnd()-.5);free.forEach(d=>plan[e.id][d].c='W');pool.slice(0,k).forEach(d=>plan[e.id][d].c='X');
  if(k&&k<free.length)units.push({e,free});
 }
 const personCost=e=>{let run=tails[e.id],c=0,su=0,sa=0,any=0;
  for(const d of days){const x=plan[e.id][d];if(!x){run=0;continue}any++;
   if(isOff(x)){run=0;if(dow(d)===0)su++;if(dow(d)===6)sa++}else{run++;if(run>S.cfg.max)c+=300*(run-S.cfg.max)}
   if(prev&&d>=from&&prev[e.id]?.[d]&&prev[e.id][d].c!==x.c)c+=20}
  return c+su*su*14+sa*sa*14+(any>13&&!su?250:0)+(any>13&&!sa?250:0)};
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
/* intermediário cobre turno abaixo do mínimo, respeitando 11h */
function cover(plan,from){
 for(const d of range(from,P1)){
  const here=S.emps.filter(e=>active(e,d)&&plan[e.id]?.[d]&&!isOff(plan[e.id][d])&&!training(e,d));
  here.forEach(e=>{if(!plan[e.id][d].man)delete plan[e.id][d].s});
  for(const g of['N','M','T']){
   const count=()=>here.filter(e=>(plan[e.id][d].s||e.g)===g).length;
   if(!S.emps.some(e=>e.g===g&&active(e,d)))continue;
   for(const e of here.filter(e=>e.g==='I'&&!plan[e.id][d].s)){
    if(count()>=S.cfg.min[g])break;
    plan[e.id][d].s=g;
    const t=worked(e,d,plan),p=worked(e,add(d,-1),plan),n=worked(e,add(d,1),plan);
    if((p&&rest(p,t)<S.cfg.rest*60)||(n&&rest(t,n)<S.cfg.rest*60))delete plan[e.id][d].s;
   }
  }
 }
}
function falta(plan,from){let f=0;for(const d of range(from,P1))for(const g of['M','T','N']){const tem=S.emps.filter(e=>e.g===g&&active(e,d)).length;if(!tem)continue;const on=S.emps.filter(e=>active(e,d)&&!training(e,d)&&plan[e.id]?.[d]&&!isOff(plan[e.id][d])&&(plan[e.id][d].s||e.g)===g).length,k=Math.max(0,S.cfg.min[g]-on);f+=k+(k&&on<2?2:0)+(k&&!on?5:0)}return f}
function generate(from){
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
   plan[e.id][d]=old?.man?{...old,fix:true}:{c:'W'};
  }}
 const tr=S.emps.filter(e=>e.start&&e.train),rest_=S.emps.filter(e=>e.start&&!e.train).map(e=>e.id);
 seed=semente;S.plan=plan;
 optimize(plan,rest_,from,prev);
 for(const e of tr){for(const d of range(from,P1)){const x=plan[e.id][d],m=plan[e.train.mentor]?.[d];if(x&&!x.man&&training(e,d)){x.c=m&&!isOff(m)?'W':'X';x.fix=true}}}
 optimize(plan,tr.map(e=>e.id),from,prev);
 cover(plan,from);
 for(const r of Object.values(plan))for(const x of Object.values(r))delete x.fix;
 delete S.plan0;S.plan=plan;
 let changed=[];if(prev)for(const e of S.emps)for(const d of range(from,P1)){const a=prev[e.id]?.[d],b=plan[e.id]?.[d];if(a&&(a.c!==b?.c||a.s!==b?.s))changed.push(e.id+d)}
 S.changed=changed;return changed.length;
}
const bounds=n=>{const d=dt(add(S.old[1],1)),dia=Math.min(d.getUTCDate(),28),em=k=>k?new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+k,dia,12)):d;const a=iso(em(n));return[a,add(iso(em(n+1)),-1)]};
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const title=n=>{const[a,b]=bounds(n);return`${br(a)} a ${br(b)}/${b.slice(0,4)}`};
function stash(){if(month>=0)S.months[P0]={plan:S.plan,lock:S.lock,changed:S.changed,pub:S.pub}}
function go(n){
 if(n<-1||n>11)return;
 stash();month=n;[P0,P1]=bounds(Math.max(n,0));
 const m=S.months[P0];
 if(m)Object.assign(S,{plan:m.plan,lock:m.lock,changed:m.changed,pub:m.pub});
 else{Object.assign(S,{plan:{},lock:P0,changed:[],pub:null});generate(P0)}
 day=P0;msg='';save();
}
/* mudou um mês: os seguintes ainda não liberados são refeitos ao abrir */
function dropLater(){for(const k of Object.keys(S.months))if(k>P0){if(S.months[k].pub)S.months[k].pub.stale=true;else delete S.months[k]}}
function alerts(){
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
  for(const w of weeks()){const av=w.filter(d=>active(e,d));if(av.length<7)continue;const off=av.filter(d=>isOff(S.plan[e.id]?.[d])).length;if(off<S.cfg.off)out.push({bad:true,t:`${e.name}: ${off} folga(s) na semana de ${br(w[0])}`})}
  const av=range(P0,P1).filter(d=>active(e,d));
  if(av.filter(d=>dow(d)===0).length>1&&!av.some(d=>dow(d)===0&&isOff(S.plan[e.id]?.[d])))out.push({bad:false,t:`${e.name}: nenhum domingo de folga`});
  if(av.filter(d=>dow(d)===6).length>1&&!av.some(d=>dow(d)===6&&isOff(S.plan[e.id]?.[d])))out.push({bad:false,t:`${e.name}: nenhum sábado de folga`});
 }
 return out;
}
/* ---------- importação ---------- */
function parseCSV(text){
 const L=text.trim().split(/\r?\n/).filter(Boolean);if(L.length<2)throw'Cole o cabeçalho e pelo menos um funcionário.';
 const sep=L[0].includes('\t')?'\t':L[0].includes(';')?';':',',head=L[0].split(sep);
 let ano=new Date().getFullYear(),ant=0;
 let dates=head.slice(2).map(h=>{const m=h.trim().match(/^(\d{1,2})\/(\d{1,2})/);if(!m||+m[2]<1||+m[2]>12||+m[1]<1||+m[1]>31)throw'Data inválida no cabeçalho: '+h;if(+m[2]<ant)ano++;ant=+m[2];return`${ano}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`});
 if(dates.length&&dt(dates.at(-1))-new Date()>200*864e5)dates=dates.map(d=>(+d.slice(0,4)-1)+d.slice(4));
 if(dates.length<7||dates.length>62||dates.some((d,i)=>i&&d!==add(dates[i-1],1)))throw'Use de 7 a 62 dias seguidos no cabeçalho.';
 const people=L.slice(1).map(l=>{const f=l.split(sep).map(x=>x.trim()),g=(f[1]||'').toUpperCase();
  if(!f[0]||!SN[g])throw`Linha "${f[0]}": o turno deve ser M, I, T ou N.`;
  const c=dates.map((_,i)=>(f[i+2]||'').toUpperCase());
  const bad=c.find(v=>v&&v!=='I'&&v!=='FA'&&!OFF.includes(v)&&!(Number(v)>=0&&Number(v)<24));if(bad)throw`Código desconhecido "${bad}" em ${f[0]}.`;
  return{name:f[0],g,c}});
 return{dates,people};
}
function extract(p,dates){
 const work=v=>!v||v==='I'||!isNaN(v);let last=-1,run=0,sun='';
 p.c.forEach((v,i)=>{if(work(v))last=i;if(!work(v)&&dow(dates[i])===0)sun=br(dates[i])});
 for(let i=p.c.length-1;i>=0&&work(p.c[i]);i--)run++;
 const freq={};p.c.forEach(v=>{if(work(v)){const h=v&&v!=='I'?+v:hm(S.cfg.time[p.g][0])/60;freq[h]=(freq[h]||0)+1}});
 const usual=Object.entries(freq).sort((a,b)=>b[1]-a[1])[0]?.[0];
 const start=last<0?null:p.c[last]&&p.c[last]!=='I'?p.c[last]*60:hm(S.cfg.time[p.g][0]);
 return{last:last<0?'—':`${br(dates[last])} ${fm(start)}–${fm(start+S.cfg.time[p.g][1])}`,run,usual:usual?fm(Math.round(usual*60)):'—',sun:sun||'não consta'};
}

/* ---------- telas ---------- */
let tab='Escala',view=window.innerWidth<700?'dia':'grade',day,session=null,csv=null,imported=null,photo='',msg='';
const TABS=['Escala','Equipe','Regras','Importar','Alertas','Portal'];
function modal(html,ok){const d=$('#dlg');d.innerHTML=`<form>${html}<div class="row" style="justify-content:flex-end">${ok?'<button type="button" value="no">Cancelar</button><button class="pri">Confirmar</button>':'<button class="pri">Fechar</button>'}</div></form>`;
 d.querySelector('[value=no]')?.addEventListener('click',()=>d.close());
 d.querySelector('form').onsubmit=ev=>{ev.preventDefault();if(!ok||ok(new FormData(ev.target))!==false)d.close()};d.showModal()}
const label=(e,c)=>!c?'':c.c==='W'?(c.s&&c.s!==e.g?S.cfg.time[c.s][0].slice(0,2):e.g):c.c;
const klass=(e,c)=>!c?'':c.c==='W'?(c.s||e.g):c.c==='FE'?'FE':'X';
const times=g=>{const[t,du]=S.cfg.time[g];return`${t}–${fm(hm(t)+du)}`};
const opts=(o,v)=>Object.entries(o).map(([k,t])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(t)}</option>`).join('');
const sorted=()=>S.emps.filter(e=>e.start).sort((a,b)=>'MITN'.indexOf(a.g)-'MITN'.indexOf(b.g));

const monthBar=()=>`<div class="row months"><button data-month="-1" ${month<0?'disabled':''} aria-label="Mês anterior">‹</button><b>${month<0?br(S.old[0])+' a '+br(S.old[1]):title(month)}</b><button data-month="1" ${month>=11?'disabled':''} aria-label="Próximo mês">›</button>${month!==0?'<button data-now>Voltar à atual</button>':''}</div>`;
const head=days=>days.map(d=>`<th class="${[0,6].includes(dow(d))?'we':''} ${dow(d)===0?'eow':''}">${WD[dow(d)]}<br>${br(d)}</th>`).join('');
function vOld(){
 return`<div class="card">${monthBar()}<p class="mut">Escala anterior, somente consulta. Em branco = trabalhou.</p><div class="scroll"><table><tr><th class="n">Nome</th>${head(OLD)}</tr>${Object.entries(S.hist).map(([n,r])=>`<tr><td class="n">${esc(n)}<br><span class="mut">${SN[r.g]}</span></td>${r.c.map((v,i)=>`<td class="${dow(OLD[i])===0?'eow':''}"><span class="chip ${v==='FE'?'FE':v&&isNaN(v)?'X':r.g}">${esc(v)}</span></td>`).join('')}</tr>`).join('')}</table></div></div>`;
}
function vEscala(){
 if(month<0)return vOld();
 const days=range(P0,P1),al=alerts(),bad=al.filter(a=>a.bad).length;
 let body;
 if(view==='grade')body=`<div class="scroll"><table><tr><th class="n">Nome</th>${head(days)}<th>Dom</th><th>Sáb</th></tr>${sorted().map(e=>`<tr><td class="n">${esc(e.name)}<br><span class="mut">${SN[e.g]}</span></td>${days.map(d=>{const c=S.plan[e.id]?.[d];return`<td class="${dow(d)===0?'eow':''}">${c?`<button class="${klass(e,c)} ${d<S.lock?'lock':''} ${c.man?'man':''} ${S.changed?.includes(e.id+d)?'chg':''}" data-cell="${e.id}|${d}" aria-label="${esc(e.name)} ${br(d)}">${label(e,c)}</button>`:'–'}</td>`}).join('')}${[0,6].map(w=>`<td>${days.filter(d=>dow(d)===w&&S.plan[e.id]?.[d]&&isOff(S.plan[e.id][d])).length}</td>`).join('')}</tr>`).join('')}</table></div>`;
 else{const on=sorted().filter(e=>S.plan[e.id]?.[day]);
  body=`<div class="row"><button data-day="-1">‹ Anterior</button><select id="day">${opts(Object.fromEntries(days.map(d=>[d,WD[dow(d)]+' '+br(d)])),day)}</select><button data-day="1">Próximo ›</button></div>`+
  ['M','I','T','N','off'].map(g=>{const l=on.filter(e=>{const c=S.plan[e.id][day];return g==='off'?isOff(c):!isOff(c)&&(c.s||e.g)===g});
   return`<h2 class="turno"><span>${g==='off'?'De folga':SN[g]} · ${l.length}</span>${g==='off'?'':'<span class="mut">'+times(g)+'</span>'}</h2><div class="row">${l.map(e=>`<button class="${klass(e,S.plan[e.id][day])}" data-cell="${e.id}|${day}">${esc(e.name)}${training(e,day)?' (treino)':''}</button>`).join('')||'<span class="mut">ninguém</span>'}</div>`}).join('')}
 return`<div class="card">${monthBar()}<h2>Escala ${7-S.cfg.off}x${S.cfg.off}</h2>
 <div class="row"><button class="${view==='dia'?'on':''}" data-view="dia">Por dia</button><button class="${view==='grade'?'on':''}" data-view="grade">Grade do mês</button><button data-tab="Alertas" class="${bad?'bad':''}">${bad} problema(s) · ${al.length-bad} aviso(s)</button></div>
 ${msg?`<p class="warn">${esc(msg)}</p>`:''}${body}
 <p class="mut">M/I/T/N = turno de casa · número = cobertura em outro horário · X = folga · borda escura = ajuste manual · borda roxa = mudou no último recálculo. Toque em uma casa para ver o motivo ou ajustar.</p></div>
 <div class="card"><h2>Gerar e liberar</h2><div class="row"><label>Recalcular a partir de (antes fica travado)<input type="date" id="from" min="${P0}" max="${P1}" value="${S.lock}"></label><button data-act="gen">Recalcular</button></div>
 <div class="row"><label>Quem fez a escala<input id="made" value="${esc(S.made)}"></label><label>Quem libera<input id="rel" value="${esc(S.released)}"></label><button class="pri" data-act="pub">Liberar no portal</button></div>
 <p class="mut">${S.pub?`Liberada por ${esc(S.pub.released)} · feita por ${esc(S.pub.made)}${S.pub.stale?' · <b class="warn">há alterações ainda não liberadas</b>':''}`:'Ainda não liberada.'}</p></div>`;
}
function vEquipe(){
 return`<div class="card"><h2>Equipe</h2><div class="list">${S.emps.map(e=>`<div><span><b>${esc(e.name)}</b><br><span class="mut">${SN[e.g]} · ${!e.start?'início a definir':e.end?'desligado a partir de '+br(e.end):'desde '+br(e.start)}${e.train?' · treino até '+br(e.train.until):''}</span></span><span class="row">${!e.start?`<button data-start="${e.id}">Definir início</button>`:''}${!e.end?`<button data-access="${e.id}">${S.users[e.id]?'Nova senha':'Liberar acesso'}</button><button data-fire="${e.id}">Desligar</button>`:''}</span></div>`).join('')}</div>
 <div class="row"><button class="pri" data-start="new">Adicionar funcionário</button></div></div>`;
}
function personForm(id){
 const e=S.emps.find(x=>x.id===id);
 modal(`<h2>${e?'Definir início':'Novo funcionário'}</h2><div class="row"><label>Nome<input name="name" required maxlength="40" value="${esc(e&&!e.name.startsWith('Nova ')?e.name:'')}"></label><label>Turno<select name="g">${opts(SN,e?.g||'M')}</select></label><label>Data de início<input type="date" name="start" required min="${P0}" max="${P1}" value="${P0}"></label><label>Modo<select name="mode"><option value="t">Titular (conta na cobertura)</option><option value="tr">Treinamento (acompanha alguém)</option></select></label><label>Acompanha<select name="mentor">${opts(Object.fromEntries(S.emps.filter(x=>x.start&&!x.end&&x.id!==id).map(x=>[x.id,x.name])))}</select></label><label>Treino até<input type="date" name="until" value="${add(P0,15)}"></label></div><p class="mut">Os dias antes do início ficam travados.</p>`,f=>{
  const name=f.get('name').trim(),start=f.get('start');
  if(!name||S.emps.some(x=>x.id!==id&&x.name.toLowerCase()===name.toLowerCase())){alertBox('Já existe alguém com esse nome. Use nome e sobrenome.');return false}
  const n=e||{id:'p'+S.n++,end:null};Object.assign(n,{name,g:f.get('g'),start,train:f.get('mode')==='tr'?{mentor:f.get('mentor'),until:f.get('until')}:null});
  if(!e)S.emps.push(n);
  S.lock=start;const q=generate(start);msg=`${name} entra em ${br(start)}. Dias anteriores travados; ${q} casa(s) futura(s) mudaram.`;tab='Escala';render();
 });
}
function alertBox(t){const d=document.createElement('p');d.className='bad';d.textContent=t;$('#dlg form').prepend(d)}
function vImportar(){
 csv??=toCSV(S.hist);
 return`<div class="card"><h2>Importar escala antiga</h2><p class="mut">Vem preenchido com uma equipe de exemplo: apague e cole a sua. Cole da planilha ou envie CSV. Turno: M, I, T ou N. Em branco = trabalhou; número = hora de entrada.</p>
 <div class="row"><label>Arquivo CSV<input type="file" id="file" accept=".csv,.txt"></label><label>Foto ou imagem (só para conferir ao lado)<input type="file" id="photo" accept="image/*"></label></div>
 ${photo?`<img class="ph" src="${photo}" alt="Escala enviada">`:''}<p class="mut">A leitura automática da foto pelo DeepSeek ainda não está ligada neste protótipo.</p>
 <textarea id="csv" aria-label="Escala em CSV">${esc(csv)}</textarea><div class="row"><button class="pri" data-act="read">Analisar</button></div>${msg?`<p class="bad">${esc(msg)}</p>`:''}
 ${imported?`<div class="scroll"><table><tr><th class="n">Nome</th><th>Último turno</th><th>Dias seguidos no fim</th><th>Entrada habitual</th><th>Último domingo folgado</th></tr>${imported.people.map(p=>{const x=extract(p,imported.dates);return`<tr><td class="n">${esc(p.name)}</td><td>${x.last}</td><td>${x.run}</td><td>${x.usual}</td><td>${x.sun}</td></tr>`}).join('')}</table></div><div class="row"><button class="pri" data-act="use">Está certo, usar e gerar</button></div>`:''}</div>`;
}
function vAlertas(){
 const al=alerts(),pend=S.emps.filter(e=>!e.start);
 return`<div class="card"><h2>Problemas e avisos</h2><ul>${al.map(a=>`<li class="${a.bad?'bad':'warn'}">${a.bad?'Problema':'Aviso'} · ${esc(a.t)}</li>`).join('')||'<li>Nenhum.</li>'}</ul></div>
 <div class="card"><h2>Dicas</h2><ul>${pend.length?`<li>${pend.length} contratação(ões) sem data de início: ainda não entram na escala.</li>`:''}<li>Um turno com 2 pessoas fica com 1 durante cada intervalo de 1h. Combinem os horários de intervalo.</li><li>Horários, folgas e mínimos são definidos na aba Regras. Confirme com o RH.</li></ul><p class="mut">Dicas por regra; o DeepSeek entra na próxima etapa.</p></div>
`;
}
function vRegras(){
 const saida=g=>fm(hm(S.cfg.time[g][0])+S.cfg.time[g][1]);
 return`<div class="card"><h2>Regras da sua equipe</h2><p class="mut">Ajuste ao seu local de trabalho e toque em Salvar e recalcular.</p>
 <div class="row"><label>Escala<select data-off>${opts({1:'6x1 (1 folga por semana)',2:'5x2 (2 folgas por semana)'},String(S.cfg.off))}</select></label><label>Máx. dias seguidos<input type="number" min="1" max="6" data-max value="${S.cfg.max}"></label><label>Descanso entre turnos (horas)<input type="number" min="8" max="24" data-rest value="${S.cfg.rest}"></label></div></div>
 ${Object.keys(SN).map(g=>`<div class="card"><h2>${SN[g]}</h2><div class="row"><label>Entrada<input type="time" data-time="${g}" value="${S.cfg.time[g][0]}"></label><label>Saída<input type="time" data-end="${g}" value="${saida(g)}"></label>${g==='I'?'':`<label>Mínimo de pessoas<input type="number" min="0" max="9" data-min="${g}" value="${S.cfg.min[g]}"></label>`}</div></div>`).join('')}
 <div class="card"><div class="row"><button class="pri" data-act="rules">Salvar e recalcular</button><button data-act="reset">Voltar à equipe de exemplo</button></div></div>`;
}
function vPortal(){
 const u=session&&S.users[session],e=S.emps.find(x=>x.id===session);
 if(!u||e.end){session=null;return`<div class="card"><h2>Portal do funcionário</h2><form id="login" class="row"><label>Usuário<input name="u" autocomplete="off" required></label><label>Senha<input type="password" name="p" required></label><button class="pri">Entrar</button></form>${msg?`<p class="bad">${esc(msg)}</p>`:''}<p class="mut">O acesso é liberado na aba Equipe. Protótipo: o login é simulado, não use senhas reais.</p></div>`}
 if(u.first)return`<div class="card"><h2>Crie a sua senha</h2><form id="newpass" class="row"><label>Nova senha (mín. 6)<input type="password" name="a" minlength="6" required></label><label>Repita<input type="password" name="b" minlength="6" required></label><button class="pri">Salvar</button></form>${msg?`<p class="bad">${esc(msg)}</p>`:''}</div>`;
 stash();
 const pubs=Object.keys(S.months).sort().map(k=>S.months[k].pub).filter(p=>p?.plan[e.id]),p=pubs.at(-1),r=pubs.length&&Object.assign({},...pubs.map(q=>q.plan[e.id]));
 return`<div class="card"><h2>Olá, ${esc(e.name)}</h2>${r?`<p class="mut">Somente consulta. Feita por ${esc(p.made)} · liberada por ${esc(p.released)}</p><div class="list">${Object.entries(r).map(([d,c])=>`<div><b>${WD[dow(d)]} ${br(d)}</b><span class="${klass(e,c)}" style="padding:3px 10px;border-radius:8px">${isOff(c)?(c.c==='FE'?'Férias':'Folga'):times(c.s||e.g)}</span></div>`).join('')}</div>`:'<p>Sua escala ainda não foi liberada.</p>'}<div class="row"><button data-act="out">Sair</button></div></div>`;
}
function cellModal(id,d){
 const e=S.emps.find(x=>x.id===id),c=S.plan[id][d],prev=range(add(d,-6),add(d,-1));
 let run=0;for(let x=add(d,-1);worked(e,x,S.plan)&&run<14;x=add(x,-1))run++;
 const same=S.emps.filter(x=>x.g===e.g&&x.id!==id&&S.plan[x.id]?.[d]&&!isOff(S.plan[x.id][d])).map(x=>x.name);
 const why=c.man?'Ajuste manual: '+c.man:training(e,d)?'Em treinamento: segue quem acompanha.':isOff(c)?`Folga após ${run} dia(s) seguido(s). No turno ficam: ${same.join(', ')||'ninguém'}.`:c.s&&c.s!==e.g?`Cobre ${SN[c.s]}, que ficaria abaixo do mínimo.`:`Trabalho: ${run+1}º dia seguido.`;
 const head=`<h2>${esc(e.name)} · ${WD[dow(d)]} ${br(d)}</h2><p><b>Por que?</b> ${esc(why)}</p>`;
 if(d<S.lock)return modal(head+'<p class="warn">Dia travado.</p>');
 modal(head+`<div class="row"><label>Mudar para<select name="c">${opts({W:'Trabalha '+SN[e.g],M:'Trabalha Manhã',I:'Trabalha Intermediário',T:'Trabalha Tarde',N:'Trabalha Noite',X:'Folga',FF:'Folga feriado',FE:'Férias',FA:'Falta',AB:'Abono'},c.c==='W'?(c.s||'W'):c.c)}</select></label><label>Motivo<input name="m" required maxlength="60" placeholder="ex.: ajuste de virada"></label></div>`,f=>{
  const v=f.get('c'),m=f.get('m').trim();if(!m)return false;
  dropLater();S.plan[id][d]=SN[v]?{c:'W',s:v,man:m}:{c:v,man:m};S.changed=[];if(S.pub)S.pub.stale=true;save();render()});
}
function render(){
 $('#nav').innerHTML=TABS.map(t=>`<button class="${t===tab?'on':''}" data-tab="${t}" aria-current="${t===tab}">${t}</button>`).join('');
 $('#app').innerHTML={Escala:vEscala,Equipe:vEquipe,Importar:vImportar,Alertas:vAlertas,Regras:vRegras,Portal:vPortal}[tab]();
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b||b.closest('dialog'))return;const x=b.dataset;
 if(b.id==='theme'){const r=document.documentElement;r.dataset.theme=r.dataset.theme==='dark'?'light':'dark';return}
 if(x.month){go(month+ +x.month);render()}
 else if('now'in x){go(0);render()}
 else if(x.tab){if(month<0&&x.tab!=='Escala')go(0);tab=x.tab;msg='';render()}
 else if(x.view){view=x.view;render()}
 else if(x.day){const n=add(day,+x.day);if(n>=P0&&n<=P1)day=n;render()}
 else if(x.cell)cellModal(...x.cell.split('|'));
 else if(x.start)personForm(x.start);
 else if(x.fire){const e=S.emps.find(a=>a.id===x.fire);modal(`<h2>Desligar ${esc(e.name)}</h2><label>A partir de<input type="date" name="d" required min="${P0}" max="${P1}" value="${S.lock}"></label><p class="mut">O acesso é cortado agora. O histórico fica.</p>`,f=>{
   const d=f.get('d');if(!e.start)S.emps=S.emps.filter(a=>a!==e);else{e.end=d>e.start?d:e.start;S.lock=d}delete S.users[e.id];msg=`${e.name} desligado. ${generate(d)} casa(s) mudaram.`;render()})}
 else if(x.access){const e=S.emps.find(a=>a.id===x.access);
   const base=e.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').trim().replace(/\s+/g,'.');let u=base,i=2;while(Object.entries(S.users).some(([k,v])=>k!==e.id&&v.u===u))u=base+i++;
   const pass=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>'abcdefghjkmnpqrstuvwxyz23456789'[n%31]).join('');
   S.users[e.id]={u,p:pass,first:true};save();render();modal(`<h2>Acesso de ${esc(e.name)}</h2><p>Usuário: <b>${esc(u)}</b><br>Senha provisória: <b>${pass}</b></p><p class="mut">Anote agora. A troca é obrigatória no primeiro acesso.</p>`)}
 else if(x.act==='gen'){const f=$('#from').value||P0;S.lock=f;msg=`Recalculado a partir de ${br(f)}: ${generate(f)} casa(s) mudaram.`;render()}
 else if(x.act==='rules'){S.lock=P0;msg=`Regras salvas: ${generate(P0)} casa(s) mudaram.`;tab='Escala';render()}
 else if(x.act==='pub'){const made=$('#made').value.trim(),rel=$('#rel').value.trim();if(!made||!rel)return modal('<p>Preencha quem fez e quem libera.</p>');
   const bad=alerts().filter(a=>a.bad).length;modal(`<h2>Liberar escala?</h2><p class="${bad?'bad':''}">${bad?bad+' problema(s) em aberto. Veja a aba Alertas.':'Sem problemas em aberto.'}</p>`,()=>{S.made=made;S.released=rel;S.pub={made,released:rel,plan:JSON.parse(JSON.stringify(S.plan))};save();render()})}
 else if(x.act==='read'){csv=$('#csv').value;try{imported=parseCSV(csv);msg=''}catch(e){imported=null;msg=String(e)}render()}
 else if(x.act==='use'){modal('<p>A equipe e a escala atuais serão substituídas pelas que você importou.</p>',()=>{
    const dd=imported.dates;S.old=[dd[0],dd.at(-1)];periodo();const ini=add(dd.at(-1),1);S.hist={};S.users={};
    S.emps=imported.people.map((p,i)=>{S.hist[p.name]={g:p.g,c:p.c};return{id:'p'+i,name:p.name,g:p.g,start:ini,end:null}});S.n=S.emps.length+1;
    month=0;[P0,P1]=bounds(0);day=P0;S.months={};S.plan={};S.lock=P0;S.pub=null;session=null;generate(P0);S.changed=[];save();tab='Escala';msg='';render()})}
 else if(x.act==='reset')modal('<p>Apagar tudo deste navegador e voltar à equipe de exemplo?</p>',()=>{month=0;S=fresh();periodo();[P0,P1]=bounds(0);day=P0;generate(P0);session=null;imported=csv=null;render()});
 else if(x.act==='out'){session=null;render()}
});
document.addEventListener('change',ev=>{
 const t=ev.target,x=t.dataset;
 if(t.id==='day'){day=t.value;render()}
 else if(t.id==='made'){S.made=t.value;save()}else if(t.id==='rel'){S.released=t.value;save()}
 else if(t.id==='file'&&t.files[0])t.files[0].text().then(s=>{csv=s;imported=null;render()});
 else if(t.id==='photo'&&t.files[0]){const r=new FileReader();r.onload=()=>{photo=r.result;render()};r.readAsDataURL(t.files[0])}
 else if(x.min){S.cfg.min[x.min]=Math.max(0,+t.value);save()}
 else if('max'in x){S.cfg.max=Math.min(6,Math.max(1,+t.value));save()}
 else if(x.time&&t.value){const c=S.cfg.time[x.time],fim=hm(c[0])+c[1];c[0]=t.value;c[1]=(fim-hm(t.value)+2880)%1440||1440;save()}
 else if(x.end&&t.value){const c=S.cfg.time[x.end];c[1]=(hm(t.value)-hm(c[0])+1440)%1440||1440;save()}
 else if('off'in x){S.cfg.off=+t.value===1?1:2;S.cfg.max=Math.min(6,S.cfg.off===1?6:S.cfg.max);save();render()}
 else if('rest'in x){S.cfg.rest=Math.min(24,Math.max(8,+t.value||11));save()}
});
document.addEventListener('submit',ev=>{
 if(ev.target.closest('dialog'))return;ev.preventDefault();const f=new FormData(ev.target);
 if(ev.target.id==='login'){const hit=Object.entries(S.users).find(([,v])=>v.u===f.get('u').trim().toLowerCase()&&v.p===f.get('p'));session=hit?.[0]||null;msg=hit?'':'Usuário ou senha incorretos.'}
 else{const u=S.users[session];if(f.get('a')!==f.get('b'))msg='As senhas não são iguais.';else if(f.get('a')===u.p)msg='Use uma senha diferente da provisória.';else{u.p=f.get('a');u.first=false;msg='';save()}}
 render();
});
if(matchMedia('(prefers-color-scheme: dark)').matches&&!document.documentElement.dataset.theme)document.documentElement.dataset.theme='dark';
if(!S?.old){S=fresh();periodo();[P0,P1]=bounds(0);day=P0;generate(P0)}
else{periodo();[P0,P1]=bounds(0);day=P0;const m=S.months[P0];if(m)Object.assign(S,{plan:m.plan,lock:m.lock,changed:m.changed,pub:m.pub})}
render();
