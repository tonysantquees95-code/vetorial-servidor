/* Telas Hoje, Relatórios e Mais, menu de baixo, dados de RH, histórico e compartilhamento. */
const ICONES_DO_MENU={
 Hoje:'<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
 Escala:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 Equipe:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3.5 3.5 0 010 7M18 15c2 .6 3 2.4 3 5"/>',
 Relatórios:'<path d="M5 20V11M12 20V4M19 20v-6"/>',
 Mais:'<path d="M4 6h16M4 12h16M4 18h16"/>'};
/* botões de ação: mesmo traço dos ícones do menu */
const ICONES_DE_ACAO={
 folga:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>',
 liberar:'<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
 imprimir:'<path d="M7 9V3h10v6M7 18H4v-7h16v7h-3M7 14h10v7H7z"/>',
 opcoes:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
 enviar:'<path d="M4 20l1.5-4A8 8 0 1112 20a8 8 0 01-4-1z"/>'};
const EM_MAIS=['Alertas','Regras','Importar'];
const numProblemas=()=>month<0?0:alerts().filter(a=>a.bad).length;
function menuDeBaixo(){
 const n=numProblemas();
 return Object.entries(ICONES_DO_MENU).map(([t,d])=>{const on=t===tab||t==='Mais'&&EM_MAIS.includes(tab);
  return`<button class="${on?'on':''}" data-tab="${t}" aria-current="${on}"><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>${t}${t==='Mais'&&n?`<span class="selo" aria-label="${n} problemas">${n}</span>`:''}</button>`}).join('');
}
const voltarAoMais=()=>'<p><button data-tab="Mais">‹ Mais</button></p>';
const iniciais=n=>n.trim().split(/\s+/).map(p=>p[0]).filter((_,i,l)=>!i||i===l.length-1).join('').toUpperCase();
const bola=e=>`<span class="bola ${e.g}" aria-hidden="true">${esc(iniciais(e.name))}</span>`;

/* ---------- RH: cargo, setor, matrícula e intervalo ---------- */
const camposDeRH=e=>`<div class="row"><label>Cargo<input name="cargo" maxlength="40" value="${esc(e.cargo||'')}"></label><label>Setor<input name="setor" maxlength="40" value="${esc(e.setor||'')}"></label><label>Matrícula<input name="mat" maxlength="20" value="${esc(e.mat||'')}"></label><label>Intervalo começa às<input type="time" name="int" value="${esc(e.int||'')}"></label></div>`;
const lerRH=f=>Object.fromEntries(['cargo','setor','mat','int'].map(k=>[k,String(f.get(k)||'').trim()]));
const intervaloDe=e=>e.int?`intervalo ${e.int}–${fm(hm(e.int)+60)}`:'';
const fichaDe=e=>[e.cargo,e.setor,e.mat&&'mat. '+e.mat].filter(Boolean).join(' · ');

/* ---------- histórico ---------- */
function registrar(t){S.log=[{q:Date.now(),t},...(S.log||[])].slice(0,100)}
const registrarMarca=(ids,cod,de,ate)=>{registrar(`${cod==='W'?'Volta ao trabalho':SITUACAO[cod]}: ${ids.map(i=>S.emps.find(e=>e.id===i)?.name).join(', ')} (${br(de)}${ate!==de?' a '+br(ate):''})`);save()};

/* ---------- Equipe ---------- */
function cartaoDePessoa(e){
 const turnos=hsDe(e).map(h=>SN[h.g]+' '+faixaDe(h.t,h.g,h.f)).join(' ou ');
 const desde=!e.start?'início a definir':e.end?'desligado a partir de '+br(e.end):'desde '+br(e.start);
 return`<details class="gente"><summary><div class="pessoa">${bola(e)}<div><b>${esc(e.name)}</b><br><span class="mut">${turnos}</span></div></div></summary>
 <p class="mut">${fichaDe(e)?esc(fichaDe(e))+'<br>':''}${desde}${e.train?' · treino até '+br(e.train.until):''}${e.int?' · '+intervaloDe(e):''}${AC[e.id]?' · login: '+esc(AC[e.id].login)+(AC[e.id].provisoria?' (senha provisória)':''):''}</p>
 <div class="row">${!e.start?`<button data-start="${e.id}">Definir início</button>`:''}<button data-edit="${e.id}">Editar</button>${e.end?'':`<button data-access="${e.id}">${AC[e.id]?'Redefinir senha':'Criar acesso'}</button><button data-fire="${e.id}">Desligar</button>`}</div></details>`;
}

/* ---------- Hoje ---------- */
const diaDeHoje=()=>{const h=hojeLocal();return h>=P0&&h<=P1?h:P0};
function turnosDo(d){
 const on=sorted().filter(e=>S.plan[e.id]?.[d]&&active(e,d));
 return{trab:on.filter(e=>!isOff(S.plan[e.id][d])),fora:on.filter(e=>isOff(S.plan[e.id][d]))};
}
function vHoje(){
 if(excluida())return`<div class="card"><h2>Sem escala neste período</h2><button class="pri" data-tab="Escala">Abrir a Escala</button></div>`;
 const d=diaDeHoje(),{trab,fora}=turnosDo(d),n=numProblemas(),eHoje=d===hojeLocal();
 return`<h2>${eHoje?'Hoje':'Primeiro dia da escala'} · ${WD[dow(d)]} ${br(d)}</h2>
 <div class="numeros"><div><b>${trab.length}</b>trabalhando</div><div><b>${fora.length}</b>fora</div><button class="${n?'bad':''}" data-tab="Alertas"><b>${n}</b>problema(s)</button></div>
 <div class="acoes duas"><button data-act="ausencia"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES_DE_ACAO.folga}</svg>Folga ou falta</button><button data-act="whats"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES_DE_ACAO.enviar}</svg>Enviar no WhatsApp</button></div>
 ${['M','I','T','N'].map(g=>{const l=trab.filter(e=>turnoDe(e,S.plan[e.id][d])===g),temGente=S.emps.some(e=>e.g===g&&active(e,d));if(!l.length&&!temGente)return'';
  return`<div class="card"><div class="titulo"><h2>${SN[g]} · ${l.length}</h2><span class="mut">${times(g)}</span></div>${l.map(e=>`<div class="pessoa">${bola(e)}<div><b>${esc(e.name)}</b><br><span class="mut">${faixa(horario(e,S.plan[e.id][d]))}${e.int?' · '+intervaloDe(e):''}</span></div></div>`).join('')||'<p class="bad">Ninguém neste turno.</p>'}</div>`}).join('')}
 ${fora.length?`<div class="card"><h2>Fora · ${fora.length}</h2>${fora.map(e=>`<div class="pessoa">${bola(e)}<div><b>${esc(e.name)}</b><br><span class="mut">${esc(SITUACAO[S.plan[e.id][d].c]||'Folga')}</span></div></div>`).join('')}</div>`:''}
`;
}
/* sem o motivo das ausências: a mensagem vai para o grupo da equipe */
function textoDoDia(d){
 const{trab,fora}=turnosDo(d);
 return`Escala de ${WD[dow(d)]} ${br(d)}\n`+['M','I','T','N'].map(g=>{const l=trab.filter(e=>turnoDe(e,S.plan[e.id][d])===g);return l.length?`\n*${SN[g]}*\n${l.map(e=>`${e.name}: ${faixa(horario(e,S.plan[e.id][d]))}`).join('\n')}`:''}).join('')+(fora.length?`\n\n*Fora:* ${fora.map(e=>e.name).join(', ')}`:'');
}
function compartilharDia(){open('https://wa.me/?text='+encodeURIComponent(textoDoDia(diaDeHoje())),'_blank','noopener')}

/* ---------- Relatórios ---------- */
/* horas = tempo no local menos 1h de intervalo (jornadas acima de 6h) */
function resumoDe(e){
 const r={dias:0,folgas:0,dom:0,min:0,extra:0,aus:0,semana:0},sem={};
 for(const d of range(P0,P1)){const c=S.plan[e.id]?.[d];if(!c||!active(e,d))continue;
  if(isOff(c)){if(['X','D','FF'].includes(c.c)){r.folgas++;if(!dow(d))r.dom++}else r.aus++;continue}
  const du=horario(e,c,d)[1],m=du>360?du-60:du;r.dias++;r.min+=m;r.extra+=c.x||0;sem[wk(d)]=(sem[wk(d)]||0)+m}
 r.semana=Math.max(0,...Object.values(sem));return r;
}
const horas=m=>`${Math.floor(m/60)}h${m%60?String(m%60).padStart(2,'0'):''}`;
function vRelatorios(){
 const gente=sorted(),log=S.log||[];
 return`<div class="card">${monthBar()}<p class="mut">Horas = tempo no local menos o intervalo. À noite a hora legal é menor (52min30), então confira com o RH. Não substitui o registro de ponto.</p><button class="cheio" data-act="csv">Baixar planilha (CSV)</button></div>
 <div class="card"><h2>Por pessoa</h2>${gente.map(e=>{const r=resumoDe(e);return`<div class="pessoa">${bola(e)}<div><b>${esc(e.name)}</b><br><span class="mut">${esc(fichaDe(e)||SN[e.g])}</span></div></div>
  <div class="rel"><span><b>${horas(r.min)}</b>no mês</span><span><b>${horas(r.semana)}</b>maior semana</span><span><b>${r.folgas}</b>folgas (${r.dom} dom.)</span><span><b>${horas(r.extra)}</b>extras</span></div>`}).join('')}</div>
 <div class="card"><h2>Ciência da equipe</h2>${gente.filter(e=>AC[e.id]).map(e=>`<div class="linha"><span>${esc(e.name)}</span>${AC[e.id].ciente?`<span class="ok">✓ ${new Date(AC[e.id].ciente).toLocaleDateString('pt-BR')}</span>`:'<span class="mut">ainda não</span>'}</div>`).join('')||'<p class="mut">Crie o acesso em Equipe para a pessoa confirmar que viu a escala.</p>'}</div>
 <div class="card"><h2>Histórico de alterações</h2>${log.slice(0,30).map(l=>`<div class="linha"><span>${esc(l.t)}</span><span class="mut">${new Date(l.q).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</span></div>`).join('')||'<p class="mut">Nada ainda.</p>'}</div>`;
}
/* célula que começa com =, +, - ou @ vira fórmula na planilha: ganha um apóstrofo */
const celulaCSV=v=>{const s=String(v??'');return'"'+(/^[=+\-@\t\r]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'};
function baixarRelatorio(){
 const linhas=[['Nome','Matrícula','Cargo','Setor','Dias trabalhados','Horas no período','Maior semana','Folgas','Domingos de folga','Horas extras','Dias de ausência'],
  ...sorted().map(e=>{const r=resumoDe(e);return[e.name,e.mat,e.cargo,e.setor,r.dias,horas(r.min),horas(r.semana),r.folgas,r.dom,horas(r.extra),r.aus]})];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+linhas.map(l=>l.map(celulaCSV).join(';')).join('\r\n')],{type:'text/csv'}));
 a.download=`escala ${P0} a ${P1}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

/* ---------- Mais ---------- */
function vMais(){
 const n=numProblemas(),item=(t,nome,det,extra='')=>`<button data-tab="${t}"><span>${nome}<small>${det}</small></span><span>${extra}›</span></button>`;
 return`<div class="menu">${item('Alertas','Alertas','Problemas e sugestões de ajuste',n?`<b class="bad">${n}</b> `:'')}${item('Regras','Regras','Mês, jornada, domingo e mínimo por turno')}${item('Importar','Importar escala','Foto, PDF ou planilha')}
 <button data-act="tour"><span>Guia passo a passo<small>Configure junto com o app</small></span><span>›</span></button></div>`;
}
