/* Entrada (coordenador ou colaborador), conversa com o servidor e a tela do colaborador. */
const ler=k=>{try{return localStorage.getItem(k)||''}catch(e){return''}};
const guardar=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(e){}};
const K={coord:'escala.coord',colab:'escala.colab',equipe:'escala.equipe'};
const LINK=new URLSearchParams(location.search).get('e')||'';
let papel='colab',erroTela='',visao=null,modoColab='dia',diaColab='';

async function api(caminho,{metodo='GET',token='',corpo}={}){
 let r;
 try{r=await fetch(caminho,{method:metodo,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:corpo?JSON.stringify(corpo):undefined})}
 catch(e){throw Object.assign(new Error('Sem internet. Tente de novo.'),{status:0})}
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(new Error(j.error||'Não deu certo. Tente de novo.'),{status:r.status});
 return j;
}
const coord=(c,o={})=>api(c,{...o,token:ler(K.coord)});
const colab=(c,o={})=>api(c,{...o,token:ler(K.colab)});
const aviso=t=>modal(`<p>${esc(t)}</p>`);
function cabecalho(quem,sair){$('#quem').textContent=quem;$('#sair').hidden=$('#ajuda').hidden=!sair;$('#salvo').textContent=''}

/* ---------- entrada ---------- */
function telaEntrada(){
 MODO='';visao=null;cabecalho('Vetorial Tech · versão de teste',false);$('#nav').innerHTML='';
 const err=erroTela?`<p class="bad" role="alert">${esc(erroTela)}</p>`:'';
 const corpo=papel==='colab'
  ?`<form id="f-entrar"><p class="mut">Use o usuário e a senha que o coordenador te passou.</p>
    <label ${LINK?'hidden':''}>Código da equipe<input name="codigo" required autocapitalize="none" autocomplete="off" value="${esc(LINK||ler(K.equipe))}"></label>
    <label>Usuário<input name="login" required autocapitalize="none" autocomplete="username"></label>
    <label>Senha<input name="senha" type="password" required autocomplete="current-password"></label>${err}<button class="pri">Entrar</button><p class="mut">Esqueceu a senha? Peça ao coordenador para redefinir.</p></form>`
  :`<div class="col"><p class="mut">Monte a escala, libere para a equipe e crie o acesso de cada colaborador. Entre com o seu Vetorial ID (se ainda não tem, crie na hora).</p>${err}<button class="pri" id="b-vid">Entrar com Vetorial ID</button></div>`;
 $('#app').innerHTML=`<div class="card entrada"><h2>Entrar na Escala Inteligente</h2>${corpo}
  <div class="papel" role="group" aria-label="Entrar como"><button data-papel="colab" aria-pressed="${papel==='colab'}">Colaborador</button><button data-papel="coord" aria-pressed="${papel==='coord'}">Coordenador</button></div></div>`;
}
function loginVetorial(){
 const j=window.open('/id?plataforma=web&nome='+encodeURIComponent('Escala Inteligente'),'vetorial-id','width=460,height=720');
 if(!j){erroTela='O navegador bloqueou a janela de entrada. Libere as janelas e toque de novo.';return telaEntrada()}
 const ouvir=ev=>{if(ev.origin!==location.origin||!ev.data?.vetorialId)return;removeEventListener('message',ouvir);guardar(K.coord,ev.data.vetorialId);try{j.close()}catch(e){}abrirCoordenador()};
 addEventListener('message',ouvir);
}

/* ---------- coordenador ---------- */
let versao=0,espera=null,enviando=false,pendente=false;
async function abrirCoordenador(){
 try{
  const r=await coord('/escala-api/coordenador');
  CONTA=r;versao=r.versao;AC=Object.fromEntries(r.acessos.map(a=>[a.emp,a]));MODO='coord';erroTela='';
  cabecalho('Coordenador'+(r.nome?' · '+r.nome:''),true);
  let dados=r.dados;
  if(!dados){try{dados=JSON.parse(ler(KEY))}catch(e){}guardar(KEY,'')}
  iniciarCoordenador(dados||null);
  if(!S.made&&r.nome){S.made=S.released=r.nome;render()}
  if(!r.dados)save();
  if(visto('coord'))tourNaPrimeiraVez();else guiaNaPrimeiraVez('coord');
 }catch(e){if(e.status===401)guardar(K.coord,'');MODO='';papel='coord';erroTela=e.message;telaEntrada()}
}
function salvarNoServidor(){if(MODO!=='coord')return;pendente=true;$('#salvo').textContent='Salvando…';clearTimeout(espera);espera=setTimeout(enviar,700)}
async function enviar(){
 if(enviando||!pendente||MODO!=='coord')return;
 enviando=true;pendente=false;
 try{versao=(await coord('/escala-api/coordenador',{metodo:'PUT',corpo:{dados:S,versao}})).versao;$('#salvo').textContent=pendente?'Salvando…':'Salvo.'}
 catch(e){$('#salvo').textContent='Não salvou: '+e.message;if(e.status===409)aviso(e.message);else if(e.status!==413){pendente=true;espera=setTimeout(enviar,5000)}}
 enviando=false;if(pendente&&$('#salvo').textContent==='Salvando…')enviar();
}
addEventListener('beforeunload',ev=>{if(pendente||enviando)ev.preventDefault()});

/* o que vai para a equipe: a escala anterior importada mais os meses liberados */
function paraPublicar(){
 const dias={},pessoas=S.emps.filter(e=>e.start).map(e=>({id:e.id,nome:e.name,g:e.g}));
 const hora=(ini,du)=>fm(ini)+'-'+fm(ini+du);
 for(const e of S.emps){
  const h=S.hist[e.name];
  if(h)range(...S.old).forEach((d,i)=>{const v=h.c[i];if(v===undefined)return;const t=entrada(e,h.g),du=S.cfg.time[h.g][1];
   (dias[d]??={})[e.id]=v&&isNaN(v)?(v==='I'?hora(hm(t),du):v):hora(v?v*60:hm(t),du)});
  for(const m of Object.values(S.months))for(const[d,c]of Object.entries(m.pub?.plan[e.id]||{})){const[t,du]=horario(e,c,d);(dias[d]??={})[e.id]=c.c==='W'?hora(hm(t),du):c.c}
 }
 return{feita:S.made,liberada:S.released,corte:corte(),pessoas,dias};
}
async function liberar(){
 try{await coord('/escala-api/publicar',{metodo:'POST',corpo:{publicado:paraPublicar()}});for(const a of Object.values(AC))delete a.ciente;registrar('Escala liberada para a equipe');save();render();aviso('Escala liberada. A equipe já pode ver.')}
 catch(e){S.pub.stale=true;save();render();aviso('A escala não foi liberada: '+e.message)}
}
async function criarAcesso(e){
 try{
  const r=await coord('/escala-api/acessos',{metodo:'POST',corpo:{emp:e.id,nome:e.name}});
  AC[e.id]={emp:e.id,login:r.login,provisoria:1};render();
  const link=`${location.origin}/escala/?e=${CONTA.codigo}`,txt=`Sua escala: ${link}\nCódigo da equipe: ${CONTA.codigo}\nUsuário: ${r.login}\nSenha provisória: ${r.senha}\nDica: abra o link e toque em Instalar, no alto, para criar o atalho no celular.`;
  modal(`<h2>Acesso de ${esc(e.name)}</h2><p style="overflow-wrap:anywhere">Link: ${esc(link)}<br>Usuário: <b>${esc(r.login)}</b><br>Senha provisória: <b>${esc(r.senha)}</b></p><p class="mut">Envie agora: a senha não aparece de novo. No primeiro acesso a pessoa cria a própria senha.</p><p><a class="botao" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a></p><p><button type="button" id="b-copiar">Copiar mensagem</button></p>`);
  $('#b-copiar').onclick=ev=>navigator.clipboard.writeText(txt).then(()=>ev.target.textContent='Copiado ✓',()=>ev.target.textContent='Não deu para copiar');
 }catch(err){aviso(err.message)}
}
const cortarAcesso=id=>{if(!AC[id])return;delete AC[id];coord('/escala-api/acessos/'+id,{metodo:'DELETE'}).catch(e=>aviso('O acesso não foi cortado: '+e.message))};
const cortarTodos=()=>{AC={};coord('/escala-api/acessos',{metodo:'DELETE'}).catch(e=>aviso('Os acessos antigos não foram cortados: '+e.message))};

/* ---------- colaborador ---------- */
async function abrirColaborador(){
 try{
  const r=await colab('/escala-api/minha');
  erroTela='';
  if(r.trocar)return telaSenha();
  visao=r;MODO='colab';
  const hoje=hojeLocal(),dias=Object.keys(r.escala?.dias||{}).sort();
  diaColab=dias.includes(diaColab)?diaColab:dias.includes(hoje)?hoje:dias.find(d=>d>hoje)||dias.at(-1)||'';
  telaColaborador();guiaNaPrimeiraVez('colab');
 }catch(e){if(e.status===401)guardar(K.colab,'');papel='colab';erroTela=e.status===401?'Entre de novo.':e.message;telaEntrada()}
}
function telaSenha(){
 MODO='';cabecalho('Colaborador',true);$('#nav').innerHTML='';
 $('#app').innerHTML=`<div class="card entrada"><h2>Crie a sua senha</h2><form id="f-senha"><label>Nova senha (mínimo 6)<input type="password" name="a" minlength="6" required autocomplete="new-password"></label><label>Repita<input type="password" name="b" minlength="6" required autocomplete="new-password"></label>${erroTela?`<p class="bad" role="alert">${esc(erroTela)}</p>`:''}<button class="pri">Salvar e ver a escala</button></form></div>`;
}
const hojeLocal=()=>{const d=new Date();return iso(new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),12)))};
const NOME_FOLGA={X:'Folga',D:'Folga',FF:'Folga feriado',FFA:'Folga feriado',FE:'Férias',FN:'Folga de Natal',FAN:'Folga de Ano Novo',FA:'Falta',AB:'Abono',AT:'Atestado',JE:'Justiça Eleitoral',CB:'Compensa banco'};
const meu=v=>!v?'Sem escala':v.includes(':')?v.replace('-',' às '):NOME_FOLGA[v]||'Folga';
/* primeiro dia do "mês" da empresa em que a data cai */
const cicloDe=d=>{const c=visao.escala.corte||1;return noCorte(d,c,dt(d).getUTCDate()>=c?0:-1)};
function telaColaborador(){
 cabecalho('Colaborador',true);
 const p=visao.escala,eu=visao.voce,nome=p?.pessoas.find(x=>x.id===eu)?.nome||'';
 $('#nav').innerHTML=p?`<button data-modo="dia" class="${modoColab==='dia'?'on':''}" aria-current="${modoColab==='dia'}">Por dia</button><button data-modo="mes" class="${modoColab==='mes'?'on':''}" aria-current="${modoColab==='mes'}">Mês</button>`:'';
 if(!p||!diaColab){$('#app').innerHTML='<div class="card"><h2>Sua escala ainda não foi liberada</h2><p class="mut">Assim que o coordenador liberar, ela aparece aqui.</p><button data-atualizar>Atualizar</button></div>';return}
 $('#quem').textContent=nome;
 const dias=Object.keys(p.dias).sort(),i=dias.indexOf(diaColab),hoje=hojeLocal();
 const rotulo=d=>(d===hoje?'Hoje, ':'')+WD[dow(d)]+' '+br(d);
 const rodape=`<p class="mut">Somente consulta. Feita por ${esc(p.feita||'—')} · liberada por ${esc(p.liberada||'—')}. <button data-atualizar>Atualizar</button></p>${visao.ciente?`<p class="mut ok">✓ Você confirmou que viu esta escala em ${new Date(visao.ciente).toLocaleDateString('pt-BR')}.</p>`:''}`;
 /* enquanto não confirmar, o pedido fica no alto, à vista */
 const pedido=visao.ciente?'':'<p><button class="pri cheio" data-ciente>Li e estou ciente desta escala</button></p>';
 if(modoColab==='mes'){
  const mes=cicloDe(diaColab),doMes=dias.filter(d=>cicloDe(d)===mes),meses=[...new Set(dias.map(cicloDe))],k=meses.indexOf(mes),fimDoMes=add(noCorte(mes,p.corte||1,1),-1);
  const linhas=[...p.pessoas].sort((a,b)=>(b.id===eu)-(a.id===eu)||'MITN'.indexOf(a.g)-'MITN'.indexOf(b.g)).filter(x=>doMes.some(d=>p.dias[d][x.id]));
  const x_g=Object.fromEntries(linhas.map(x=>[x.id,x.g]));
  const principal=Object.fromEntries(linhas.map(x=>{const n={};for(const d of doMes){const v=p.dias[d][x.id];if(v?.includes(':'))n[v]=(n[v]||0)+1}return[x.id,Object.keys(n).sort((a,b)=>n[b]-n[a])[0]]}));
  const cel=(v,id)=>!v?'<span class="mut">–</span>':v.includes(':')?`<span class="chip ${x_g[id]}" title="${v}">${v===principal[id]?'&nbsp;':v.slice(0,2)+'h'}</span>`:`<span class="chip ${v==='FE'?'FE':'X'}">${esc(v)}</span>`;
  $('#app').innerHTML=`${pedido}<div class="card"><div class="row months"><button data-mes="${meses[k-1]||''}" ${k<=0?'disabled':''} aria-label="Mês anterior">‹</button><b>${br(mes)} a ${br(fimDoMes)}/${fimDoMes.slice(0,4)}</b><button data-mes="${meses[k+1]||''}" ${k>=meses.length-1?'disabled':''} aria-label="Próximo mês">›</button></div>
  <div class="scroll"><table><tr><th class="n">Nome</th>${head(doMes)}</tr>${linhas.map(x=>`<tr class="${x.id===eu?'eu':''}"><td class="n">${x.id===eu?'<span class="tag">Você</span><br>':''}${esc(x.nome)}</td>${doMes.map(d=>`<td class="${dow(d)===0?'eow':''}">${cel(p.dias[d][x.id],x.id)}</td>`).join('')}</tr>`).join('')}</table></div>
  <p class="mut">Casa colorida em branco = horário principal da pessoa; número = outra hora de entrada. Seu dia de folga aparece marcado; dos colegas aparece só quem trabalha.</p>${rodape}</div>`;
  return;
 }
 const linha=p.dias[diaColab],trabalham=p.pessoas.filter(x=>linha[x.id]?.includes(':')).sort((a,b)=>linha[a.id].localeCompare(linha[b.id])||a.nome.localeCompare(b.nome));
 const proximos=dias.slice(i+1,i+8);
 $('#app').innerHTML=`${pedido}<div class="row months"><button data-dia="${dias[i-1]||''}" ${i<=0?'disabled':''} aria-label="Dia anterior">‹</button><b>${rotulo(diaColab)}</b><button data-dia="${dias[i+1]||''}" ${i>=dias.length-1?'disabled':''} aria-label="Próximo dia">›</button></div>
 ${diaColab!==hoje?`<p class="mut">${dias.includes(hoje)?'<button data-dia="'+hoje+'">Voltar para hoje</button>':'A escala liberada não tem o dia de hoje.'}</p>`:''}
 <div class="card voce"><span class="tag">Você</span> <b>${esc(nome)}</b><div class="hora">${esc(meu(linha[eu]))}</div>${proximos.length?`<p class="mut">Seus próximos dias</p>${proximos.map(d=>`<div class="linha"><span>${WD[dow(d)]} ${br(d)}</span><b>${esc(meu(p.dias[d][eu]))}</b></div>`).join('')}`:''}</div>
 <div class="card"><h2>Quem trabalha ${diaColab===hoje?'hoje':'neste dia'} · ${trabalham.length}</h2>${trabalham.map(x=>`<div class="linha ${x.id===eu?'eu':''}"><span>${esc(x.nome)} ${x.id===eu?'<span class="tag">Você</span>':''}</span><span>${esc(meu(linha[x.id]))}</span></div>`).join('')||'<p class="mut">Ninguém escalado.</p>'}</div>${rodape}`;
}

/* ---------- guia de primeiro acesso ---------- */
const GUIA={
 coord:[
  ['1. Monte a equipe','Importe uma escala pronta ou cadastre cada pessoa. Depois, em <b>Equipe</b> › <b>Editar</b>, preencha cargo, setor, matrícula, intervalo e horários.'],
  ['2. Defina as regras','Em <b>Mais</b> › <b>Regras</b>, escolha o mês da empresa, o descanso e o mínimo por turno. Confira o acordo da categoria.'],
  ['3. Ajuste a escala','Em <b>Escala</b>, toque num dia para trocar horário, dar folga, atestado ou férias. Se faltar gente, o app sugere quem cobre.'],
  ['4. Confira os alertas','Em <b>Mais</b> › <b>Alertas</b>, resolva o que estiver em vermelho antes de liberar.'],
  ['5. Libere e avise','No fim da <b>Escala</b>, toque em <b>Liberar para a equipe</b>. Em <b>Equipe</b>, crie o acesso de cada um e mande pelo WhatsApp.'],
  ['6. Acompanhe','<b>Hoje</b> mostra quem trabalha agora. <b>Relatórios</b> mostra horas, folgas, domingos, quem já deu ciência e o histórico.']],
 colab:[
  ['Você','O primeiro cartão mostra o seu horário do dia e os seus próximos dias.'],
  ['Quem trabalha','Role para baixo para ver quem trabalha no mesmo dia. As setas no alto trocam o dia.'],
  ['O mês inteiro','Toque em <b>Mês</b> para ver a escala toda; a sua linha vem primeiro, marcada com <b>Você</b>.']]};
const visto=quem=>ler('escala.guia.'+quem);
function guia(quem,i=0){
 const passos=GUIA[quem],[titulo,texto]=passos[i],ultimo=i===passos.length-1,d=$('#dlg');
 d.innerHTML=`<div class="guia"><p class="mut">Como usar · ${i+1} de ${passos.length}</p><h2>${titulo}</h2><p>${texto}</p>
  <div class="pontos" aria-hidden="true">${passos.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</div>
  <div class="row"><button type="button" data-g="fim">${ultimo?'Fechar':'Pular'}</button>${i?'<button type="button" data-g="antes">Voltar</button>':''}<button type="button" class="pri" data-g="depois">${ultimo?'Começar':'Próximo'}</button></div></div>`;
 if(quem==='coord'&&S?.emps.length){const t=document.createElement('button');t.type='button';t.textContent='Fazer o tour de configuração';t.onclick=()=>{d.close();tour()};d.querySelector('.guia').append(t)}
 d.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{const g=b.dataset.g;if(g==='antes')guia(quem,i-1);else if(g==='depois'&&!ultimo)guia(quem,i+1);else d.close()});
 guardar('escala.guia.'+quem,'1');
 if(!d.open)d.showModal();
}
function guiaNaPrimeiraVez(quem){if(!visto(quem)&&!$('#dlg').open)guia(quem)}

/* ---------- instalar na tela inicial ---------- */
let convite=null;
const instalada=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
$('#instalar').hidden=instalada();
addEventListener('beforeinstallprompt',ev=>{ev.preventDefault();convite=ev});
addEventListener('appinstalled',()=>{convite=null;$('#instalar').hidden=true});
async function instalar(){
 if(convite){const c=convite;convite=null;c.prompt();return}
 modal(/iPhone|iPad|iPod/.test(navigator.userAgent)
  ?'<h2>Instalar na tela inicial</h2><p>No Safari, toque em <b>Compartilhar</b> (o quadrado com a seta) e depois em <b>Adicionar à Tela de Início</b>.</p>'
  :'<h2>Instalar na tela inicial</h2><p>No navegador, toque no menu <b>⋮</b> e depois em <b>Adicionar à tela inicial</b> ou <b>Instalar app</b>.</p>');
}

/* ---------- toques e formulários ---------- */
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b||b.closest('dialog'))return;const x=b.dataset;
 if(b.id==='theme'){const r=document.documentElement;r.dataset.theme=r.dataset.theme==='dark'?'light':'dark'}
 else if(b.id==='b-vid')loginVetorial();
 else if(b.id==='sair')sair();
 else if(b.id==='instalar')instalar();
 else if(b.id==='ajuda')guia(MODO==='coord'?'coord':'colab');
 else if(x.papel){papel=x.papel;erroTela='';telaEntrada()}
 else if(x.modo){modoColab=x.modo;telaColaborador()}
 else if(x.dia){diaColab=x.dia;telaColaborador()}
 else if(x.mes){const h=hojeLocal();diaColab=cicloDe(h)===x.mes&&visao.escala.dias[h]?h:Object.keys(visao.escala.dias).sort().find(d=>cicloDe(d)===x.mes);telaColaborador()}
 else if('atualizar'in x)abrirColaborador();
 else if('ciente'in x)colab('/escala-api/ciente',{metodo:'POST'}).then(abrirColaborador).catch(e=>aviso(e.message));
});
async function sair(){
 if(MODO==='coord'){clearTimeout(espera);await enviar();if((pendente||enviando)&&!confirm('Há alterações que ainda não foram salvas. Sair mesmo assim?'))return;
  await coord('/id/sair',{metodo:'POST'}).catch(()=>{});guardar(K.coord,'');pendente=false;papel='coord'}
 else{await colab('/escala-api/sair',{metodo:'POST'}).catch(()=>{});guardar(K.colab,'');papel='colab'}
 AC={};CONTA=null;S=null;erroTela='';fecharTour();proposta=desfazerAjuste=null;$('#dlg').close();telaEntrada();
}
document.addEventListener('submit',async ev=>{
 const t=ev.target;if(t.id!=='f-entrar'&&t.id!=='f-senha')return;
 ev.preventDefault();const f=Object.fromEntries(new FormData(t)),b=t.querySelector('button');b.disabled=true;
 try{
  if(t.id==='f-entrar'){const r=await api('/escala-api/entrar',{metodo:'POST',corpo:{codigo:f.codigo.trim(),login:f.login.trim(),senha:f.senha.trim()}});guardar(K.colab,r.token);guardar(K.equipe,f.codigo.trim())}
  else{if(f.a!==f.b)throw new Error('As senhas não são iguais.');await colab('/escala-api/senha',{metodo:'POST',corpo:{nova:f.a}})}
  erroTela='';await abrirColaborador();
 }catch(e){erroTela=e.message;t.id==='f-entrar'?telaEntrada():telaSenha()}
});
if(matchMedia('(prefers-color-scheme: dark)').matches&&!document.documentElement.dataset.theme)document.documentElement.dataset.theme='dark';
/* o link da equipe é do colaborador; sem link, volta para quem já estava dentro */
if(LINK){ler(K.colab)&&ler(K.equipe)===LINK?abrirColaborador():(guardar(K.colab,''),telaEntrada())}
else if(ler(K.coord))abrirCoordenador();
else if(ler(K.colab))abrirColaborador();
else telaEntrada();
