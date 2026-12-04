/* "Sugerir ajustes": procura mudanças pequenas que resolvem os problemas sem criar outro.
   Nada muda sem a pessoa aprovar; manual, férias, atestado, treino e dias que já passaram não são tocados. */
let proposta=null,desfazerAjuste=null;
const MOTIVO='ajuste sugerido';
const diaCurto=d=>`${WD[dow(d)].toLowerCase()} ${br(d)}`;

/* os problemas de uma pessoa e de alguns dias, em pedaços comparáveis: chave -> tamanho */
function problemasDaPessoa(e,plan,out){
 let run=tail(e,P0);
 for(const d of range(P0,P1)){const t=worked(e,d,plan);
  if(!t){run=0;continue}
  if(++run>S.cfg.max)out['seguidos|'+e.id]=(out['seguidos|'+e.id]||0)+1;
  const p=worked(e,add(d,-1),plan);if(p&&rest(p,t)<S.cfg.rest*60)out[`descanso|${e.id}|${d}`]=1;
 }
 for(const w of weeks()){
  if(w.filter(d=>active(e,d)).length<7)continue;
  const n=S.cfg.off-w.filter(d=>{const x=plan[e.id]?.[d];return isOff(x)&&!(x?.rd&&domingoExtra())}).length;
  if(n>0)out[`folgas|${e.id}|${w[0]}`]=n;
 }
 const dias=domingosDe(P0,P1).filter(d=>active(e,d)&&plan[e.id]?.[d]&&!training(e,d));
 if(domingoDe(e)==='alt'){for(const d of dias)if(folgouNoDomingo(e,d,plan)===false&&folgouNoDomingo(e,add(d,-7),plan)===false)out[`domingo|${e.id}|${d}`]=1}
 else if(dias.length>2&&!dias.some(d=>folgaDeDomingo(plan[e.id][d])))out['domingo|'+e.id]=1;
}
const noTurno=(plan,g,d)=>S.emps.filter(e=>{const x=plan[e.id]?.[d];return x&&active(e,d)&&!training(e,d)&&!isOff(x)&&turnoDe(e,x)===g}).length;
function problemasDoDia(d,plan,out){
 for(const g of['M','T','N']){const n=noTurno(plan,g,d),falta=S.cfg.min[g]-n;if(falta>0)out[`turno|${g}|${d}`]=falta+(n?0:2)}
}
function problemas(plan){
 const out={};
 for(const e of S.emps.filter(e=>e.start))problemasDaPessoa(e,plan,out);
 for(const d of range(P0,P1))problemasDoDia(d,plan,out);
 return out;
}
/* quanto o movimento melhora; 0 se piorar qualquer coisa */
function ganho(plan,mov){
 const gente=[...new Set(mov.muda.map(m=>m[0]))].map(id=>S.emps.find(e=>e.id===id)),dias=[...new Set(mov.muda.map(m=>m[1]))];
 const medir=()=>{const o={};for(const e of gente)problemasDaPessoa(e,plan,o);for(const d of dias)problemasDoDia(d,plan,o);return o};
 const antes=medir(),guardado=aplicar(plan,mov),depois=medir();
 for(const[id,d,c]of guardado)plan[id][d]=c;
 let g=0;
 for(const k of new Set([...Object.keys(antes),...Object.keys(depois)])){const dif=(antes[k]||0)-(depois[k]||0);if(dif<0)return 0;g+=dif}
 return g;
}
/* aplica e devolve o que havia antes */
function aplicar(plan,mov){
 return mov.muda.map(([id,d,c])=>{const velho=plan[id][d];plan[id][d]=c;return[id,d,velho]});
}

const primeiroDia=()=>{const h=iso(new Date());return h>P0?h:P0};
/* só mexe no que o programa montou */
const mexivel=(e,d,x)=>!!x&&d>=primeiroDia()&&d<=P1&&active(e,d)&&!training(e,d)&&!x.man&&!x.aus&&!ausenciaEm(e.id,d)&&['W','X'].includes(x.c);
const trabalho=(e,g)=>casa(e,'W',g,null,0,MOTIVO);
const folgaSugerida=extra=>({c:'X',man:MOTIVO,...(extra?{rd:true}:{})});

/* os movimentos possíveis em volta de um problema */
function movimentos(plan,chave){
 const[tipo,a,b]=chave.split('|'),out=[];
 const turnos=(e,d)=>hsDe(e).map(h=>h.g).filter((g,i,l)=>l.indexOf(g)===i&&g!==turnoDe(e,plan[e.id][d]));
 const trocarTurno=(e,d)=>{const x=plan[e.id]?.[d];if(!mexivel(e,d,x)||x.c!=='W')return;
  for(const g of turnos(e,d))out.push({muda:[[e.id,d,trabalho(e,g)]],t:`${e.name} passa de ${SN[turnoDe(e,x)]} para ${SN[g]} em ${diaCurto(d)}`,custo:2})};
 /* leva a folga de um dia para outro da mesma semana (segunda a sábado) */
 const moverFolga=(e,de,para)=>{const x=plan[e.id]?.[de],y=plan[e.id]?.[para];
  if(de===para||wk(de)!==wk(para)||!dow(de)||!dow(para)||!mexivel(e,de,x)||!mexivel(e,para,y)||x.c!=='X'||x.rd||y.c!=='W')return;
  for(const g of hsDe(e).map(h=>h.g).filter((g,i,l)=>l.indexOf(g)===i))
   out.push({muda:[[e.id,de,trabalho(e,g)],[e.id,para,folgaSugerida()]],t:`${e.name}: mudar a folga de ${diaCurto(de)} para ${diaCurto(para)}${g===e.g?'':` e trabalhar ${SN[g]} em ${br(de)}`}`,custo:g===e.g?1:3})};
 const darFolga=(e,d)=>{const x=plan[e.id]?.[d];if(mexivel(e,d,x)&&x.c==='W'&&dow(d))out.push({muda:[[e.id,d,folgaSugerida()]],t:`Dar folga a ${e.name} em ${diaCurto(d)}`,custo:4})};
 /* leva o domingo de folga de quem é "1 por mês" para outro domingo */
 const moverDomingo=(e,de)=>{const x=plan[e.id]?.[de];
  if(!domingoExtra()||domingoDe(e)!=='mes'||!mexivel(e,de,x)||x.c!=='X'||!x.rd)return;
  for(const d of domingosDe(P0,P1)){const y=plan[e.id]?.[d];if(d!==de&&mexivel(e,d,y)&&y.c==='W')
   for(const g of hsDe(e).map(h=>h.g).filter((g,i,l)=>l.indexOf(g)===i))out.push({muda:[[e.id,de,trabalho(e,g)],[e.id,d,folgaSugerida(true)]],t:`${e.name}: trocar o domingo de folga de ${br(de)} para ${br(d)}${g===e.g?'':` e trabalhar ${SN[g]} em ${br(de)}`}`,custo:g===e.g?2:3})}};

 if(tipo==='turno'){
  const g=a,d=b;
  for(const e of S.emps.filter(e=>active(e,d)&&pode(e,g))){const x=plan[e.id]?.[d];if(!x)continue;
   trocarTurno(e,d);
   if(x.c==='X'){for(const para of range(wk(d),add(wk(d),5)))moverFolga(e,d,para);moverDomingo(e,d)}
  }
  return out;
 }
 const e=S.emps.find(x=>x.id===a);
 if(tipo==='domingo'){
  /* alternado: o domingo apontado (ou o anterior); mensal: qualquer um do período */
  for(const d of b?[b,add(b,-7)]:domingosDe(P0,P1)){const x=plan[e.id]?.[d];
   if(!mexivel(e,d,x)||x.c!=='W')continue;
   if(domingoExtra())out.push({muda:[[e.id,d,folgaSugerida(true)]],t:`Dar o domingo ${br(d)} de folga a ${e.name}`,custo:1});
   else for(const de of range(wk(d),add(wk(d),5))){const y=plan[e.id]?.[de];if(mexivel(e,de,y)&&y.c==='X')
    out.push({muda:[[e.id,de,trabalho(e,e.g)],[e.id,d,folgaSugerida(true)]],t:`${e.name}: folgar no domingo ${br(d)} em vez de ${diaCurto(de)}`,custo:1})}
  }
  return out;
 }
 /* folgas da semana, descanso e dias seguidos */
 const dias=tipo==='folgas'?range(b,add(b,6)):tipo==='descanso'?[add(b,-1),b]:range(P0,P1);
 for(const d of dias){
  if(!plan[e.id]?.[d])continue;
  if(tipo!=='folgas'){trocarTurno(e,d);for(const de of range(wk(d),add(wk(d),5)))moverFolga(e,de,d)}
  else darFolga(e,d); /* folga nova só quando está faltando: não muda a jornada de ninguém */
 }
 return out;
}

const PESO={turno:0,descanso:1,folgas:2,domingo:3,seguidos:4};
const ordemDeProblema=(p,a,b)=>PESO[a.split('|')[0]]-PESO[b.split('|')[0]]||p[b]-p[a]||a.localeCompare(b);
function explicar(chave){
 const[tipo,a,b]=chave.split('|'),nome=id=>S.emps.find(e=>e.id===id)?.name||'';
 if(tipo==='turno')return`${SN[a]} abaixo do mínimo (${S.cfg.min[a]}) em ${diaCurto(b)}`;
 if(tipo==='descanso')return`${nome(a)} com menos de ${S.cfg.rest}h de descanso antes de ${br(b)}`;
 if(tipo==='folgas')return`${nome(a)} sem todas as folgas na semana de ${br(b)}`;
 if(tipo==='domingo')return`${nome(a)} sem o domingo de folga${b?' em '+br(b):''}`;
 return`${nome(a)} com mais de ${S.cfg.max} dias seguidos`;
}
/* resolve um de cada vez numa cópia: cada sugestão já considera as anteriores */
function ajustesSugeridos(){
 const plan=JSON.parse(JSON.stringify(S.plan)),total=Object.keys(problemas(plan)).length,lista=[],sem=new Set();
 for(let volta=0;volta<150;volta++){
  const p=problemas(plan),chave=Object.keys(p).filter(k=>!sem.has(k)).sort((a,b)=>ordemDeProblema(p,a,b))[0];
  if(!chave)break;
  const bons=movimentos(plan,chave).map(m=>({...m,g:ganho(plan,m)})).filter(m=>m.g>0).sort((a,b)=>b.g-a.g||a.custo-b.custo);
  const opcoes=bons.filter((m,i)=>bons.findIndex(n=>n.t===m.t)===i).slice(0,3);
  if(!opcoes.length){sem.add(chave);continue}
  lista.push({motivo:explicar(chave),opcoes,marcada:true,escolhida:0});
  aplicar(plan,opcoes[0]);
 }
 const resto=Object.keys(problemas(plan)).sort((a,b)=>ordemDeProblema(problemas(plan),a,b));
 return{P0,total,resolvidos:total-resto.length,lista,sem:resto.map(explicar),faltaGente:resto.some(k=>k.startsWith('turno|'))};
}
/* aplica as marcadas, conferindo de novo uma a uma: a que passou a piorar algo fica de fora */
function aplicarSugestoes(){
 const antes=JSON.stringify(S.plan),mudadas=[];let feitas=0,fora=0;
 for(const s of proposta.lista.filter(s=>s.marcada)){
  const m=s.opcoes[s.escolhida];
  if(m.muda.every(([id,d])=>{const x=S.plan[id]?.[d];return x&&!x.man&&!x.aus})&&ganho(S.plan,m)>0){aplicar(S.plan,JSON.parse(JSON.stringify(m)));mudadas.push(...m.muda.map(([id,d])=>id+d));feitas++}else fora++;
 }
 proposta=null;
 if(feitas){mudou();S.changed=mudadas;save();desfazerAjuste={P0,antes,depois:JSON.stringify(S.plan)}}
 msg=`${feitas} ajuste(s) aplicado(s).${fora?` ${fora} ficou(aram) de fora porque dependia(m) de outro que não foi aplicado.`:''}${feitas&&S.pub?' Libere a escala de novo para a equipe ver.':''}`;
 render();
}
const podeDesfazer=()=>desfazerAjuste&&desfazerAjuste.P0===P0&&desfazerAjuste.depois===JSON.stringify(S.plan);
function desfazerSugestoes(){
 if(!podeDesfazer())return;
 S.plan=JSON.parse(desfazerAjuste.antes);desfazerAjuste=null;mudou();msg='Ajustes desfeitos.';render();
}
function vSugestoes(temProblema){
 const aviso=msg?`<p class="warn" role="status">${esc(msg)}</p>`:'';
 const desfaz=podeDesfazer()?'<button data-act="desfazer">Desfazer ajustes</button>':'';
 if(!proposta||proposta.P0!==P0)return`${aviso}<div class="row">${temProblema?'<button class="pri" data-act="sugerir">Sugerir ajustes</button>':''}${desfaz}</div>`;
 const q=proposta;
 return`<div class="card" id="sugestoes"><h2>Ajustes sugeridos</h2><p>${q.total} ponto(s) com problema · <b>${q.resolvidos} ${q.resolvidos===1?'tem':'têm'} solução</b>. Nada muda até você aplicar.</p>
 <div class="list">${q.lista.map((s,i)=>`<div class="sugestao"><label class="opcao"><input type="checkbox" data-marca="${i}" ${s.marcada?'checked':''}><span>${esc(s.opcoes[s.escolhida].t)}<br><span class="mut">Motivo: ${esc(s.motivo)}</span></span></label>${s.opcoes.length>1?`<label>Outra saída<select data-saida-de="${i}">${opts(Object.fromEntries(s.opcoes.map((o,k)=>[k,o.t])),String(s.escolhida))}</select></label>`:''}</div>`).join('')}</div>
 ${q.sem.length?`<details ${q.lista.length?'':'open'}><summary>${q.sem.length} sem solução só trocando dias</summary><ul>${q.sem.slice(0,60).map(t=>`<li>${esc(t)}</li>`).join('')}</ul><p class="mut">${q.faltaGente?'Para o turno com gente de menos: combine hora extra, dê mais um horário a alguém em Equipe, contrate ou baixe o mínimo em Regras. Você decide.':'Ajuste à mão na aba Escala.'}</p></details>`:''}
 <div class="row">${q.lista.length?'<button class="pri" data-act="aplicar">Aplicar marcados</button>':''}<button data-act="fechar-sugestoes">Fechar</button></div></div>`;
}
function procurarAjustes(){
 msg='Procurando ajustes…';proposta=null;render();
 setTimeout(()=>{proposta=ajustesSugeridos();msg='';render()},30);
}
document.addEventListener('change',ev=>{
 const t=ev.target,x=t.dataset;if(!proposta)return;
 if('marca'in x)proposta.lista[+x.marca].marcada=t.checked;
 else if('saidaDe'in x){proposta.lista[+x.saidaDe].escolhida=+t.value;render()}
});
