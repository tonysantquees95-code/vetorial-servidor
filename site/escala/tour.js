/* Tour de configuração: abre a aba certa, destaca o lugar e a pessoa já configura ali. */
const PASSOS=[
 {aba:'Equipe',alvo:'#app .card .list',titulo:'Equipe e horários',texto:'Toque em Editar para escolher o turno e até 3 horários de cada pessoa. A saída é calculada sozinha.'},
 {aba:'Equipe',alvo:'#domingos',titulo:'Domingo de folga',texto:'Marque quem folga 1 domingo por mês e quem folga domingo sim, domingo não.'},
 {aba:'Regras',alvo:'#regra-domingo',titulo:'Regras do seu local',texto:'Diga se o domingo é folga a mais. Confira também o período do mês, o descanso e o mínimo por turno.'},
 {aba:'Escala',alvo:'#app [data-act="ausencia"]',titulo:'Férias e atestados',texto:'Marque de um dia até outro férias, atestado ou folga que já está combinada.'},
 {aba:'Escala',alvo:'#acoes',titulo:'Gerar e liberar',texto:'Em Opções você gera de novo. Veja os problemas nos alertas e depois toque em Liberar.'}];
let passoDoTour=-1,passosFeitos=[];

function tour(){
 if(MODO!=='coord'||!S.emps.length)return;
 try{passosFeitos=JSON.parse(ler('escala.tour.feitos'))||[]}catch(e){passosFeitos=[]}
 guardar('escala.tour','1');
 const falta=PASSOS.findIndex((_,i)=>!passosFeitos.includes(i));
 irNoTour(falta<0?0:falta);
}
function tourNaPrimeiraVez(){if(!ler('escala.tour')&&!$('#dlg').open)tour()}
function irNoTour(i){
 passoDoTour=i;
 if(month!==0)go(0);
 tab=PASSOS[i].aba;msg='';render();
 desenharTour();
 $('.alvo')?.scrollIntoView({block:'start'});
}
function fecharTour(){passoDoTour=-1;$('#tour')?.remove();document.body.style.paddingBottom='';$('.alvo')?.classList.remove('alvo')}
/* a tela é redesenhada a cada toque: o destaque volta junto */
function tourMarcar(){
 if(passoDoTour<0)return;
 const p=PASSOS[passoDoTour];
 if(tab===p.aba)$(p.alvo)?.classList.add('alvo');
}
function desenharTour(){
 const el=(tipo,texto,classe)=>{const x=document.createElement(tipo);if(texto)x.textContent=texto;if(classe)x.className=classe;return x};
 const botao=(texto,acao,classe)=>{const b=el('button',texto,classe);b.type='button';b.onclick=ev=>{ev.stopPropagation();acao()};return b};
 $('#tour')?.remove();
 const i=passoDoTour,p=PASSOS[i],caixa=el('aside'),barra=el('div','','passos'),linha=el('div','','row'),ultimo=i===PASSOS.length-1;
 caixa.id='tour';caixa.setAttribute('aria-label','Tour de configuração');
 PASSOS.forEach((_,k)=>barra.append(el('span',passosFeitos.includes(k)?'✓':String(k+1),(k===i?'on ':'')+(passosFeitos.includes(k)?'ok':''))));
 const seguir=()=>ultimo?fecharTour():irNoTour(i+1);
 linha.append(botao('Sair',fecharTour));
 if(i)linha.append(botao('Voltar',()=>irNoTour(i-1)));
 if(!ultimo)linha.append(botao('Depois',seguir));
 linha.append(botao(ultimo?'Concluir ✓':'Feito ✓',()=>{if(!passosFeitos.includes(i))passosFeitos.push(i);guardar('escala.tour.feitos',JSON.stringify(passosFeitos));seguir()},'pri'));
 caixa.append(barra,el('h2',p.titulo),el('p',p.texto),linha);
 document.body.append(caixa);
 /* sobra espaço para nada ficar escondido atrás do tour */
 document.body.style.paddingBottom=caixa.offsetHeight+'px';
}
