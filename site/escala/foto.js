/* Ler a escala por foto ou PDF: a IA transcreve, o coordenador confere na grade e só então segue a importação normal. */
let lido=null,fotoURL='',lendo=false,erroFoto='',restam=null;
function limparFoto(){lido=null;fotoURL='';erroFoto='';restam=null}
const datasLidas=()=>range(lido.inicio,lido.fim);
const duvidas=()=>lido.pessoas.reduce((n,p)=>n+p.c.filter(v=>v==='?').length,0);

const textoRestam=()=>typeof restam==='number'?`; hoje restam ${Number(restam)}`:'';
function vFoto(){
 if(restam===null&&MODO==='coord'){restam='';coord('/escala-api/leituras').then(r=>{restam=r.restantes;const e=$('#restam');if(e)e.textContent=textoRestam()}).catch(()=>{})}
 return`<div class="card"><h2>Ler foto ou PDF da escala</h2>
 <p class="mut">Tire a foto de frente, sem sombra, com o período e todos os dias aparecendo. A imagem, com os nomes da equipe, é enviada ao Google Gemini para ser lida e não fica guardada aqui. São 5 leituras por dia<span id="restam">${textoRestam()}</span>.</p>
 <div class="row"><label>Foto ou PDF<input type="file" id="arq-foto" accept="image/*,application/pdf" ${lendo?'disabled':''}></label></div>
 ${lendo?'<p role="status"><b>Lendo a escala…</b> <span id="tempo-lendo"></span><br><span class="mut">Costuma levar de 15 a 30 segundos. Não feche a página.</span></p>':''}${erroFoto?`<p class="bad" role="alert">${esc(erroFoto)}</p>`:''}
 ${fotoURL?`<div class="scroll"><img class="ph" src="${fotoURL}" alt="Escala enviada"></div>`:''}${lido?vRevisao():''}</div>`;
}
function vRevisao(){
 const dias=datasLidas(),n=duvidas(),tortas=lido.pessoas.filter(p=>p.torta).map(p=>p.nome);
 const dm=d=>br(d)+'/'+String(d).slice(0,4),t=lido.titulo;
 return`<h2 class="turno">Confira antes de usar</h2>${t&&dias.length?`<p class="bad" id="aviso-periodo">O título diz ${esc(dm(t.inicio))} a ${esc(dm(t.fim))}, mas os dias do cabeçalho não batem. Usei <b>${esc(dm(lido.inicio))} a ${esc(dm(lido.fim))}</b>.</p>`:''}
 <div class="row"><label>Primeiro dia da escala<input type="date" data-linicio value="${esc(lido.inicio)}"></label><span class="mut">Vai até ${esc(dm(lido.fim))}. Data errada? Troque aqui.</span></div><p class="mut">Compare linha por linha com a foto: a IA pode errar. Em branco = trabalhou; - = ainda não estava na equipe.</p>
 <p class="${n?'bad':'mut'}" id="duvidas">${n?`${n} casa(s) com ? precisam ser preenchidas (apague o ? se trabalhou).`:'Nenhuma dúvida marcada. Mesmo assim, confira.'}</p>
 ${tortas.length?`<p class="bad">Não consegui ler a maior parte dos dias de: ${esc(tortas.join(', '))}. Preencha pela foto.</p>`:''}
 <div class="scroll revisao"><table><tr><th class="n">Nome e turno</th>${head(dias)}</tr>${lido.pessoas.map((p,i)=>`<tr><td class="n"><input class="nome" data-lnome="${i}" maxlength="40" value="${esc(p.nome)}" aria-label="Nome"><br><select data-lturno="${i}" aria-label="Turno de ${esc(p.nome)}">${opts(SN,p.g)}</select></td>${p.c.map((v,k)=>`<td><input data-lcel="${i}|${k}" class="${v==='?'?'duvida':''}" maxlength="3" value="${esc(v)}" autocomplete="off" aria-label="${esc(p.nome)} ${br(dias[k])}"></td>`).join('')}</tr>`).join('')}</table></div>
 <div class="row"><button class="pri" data-foto="conferi">Conferi, continuar</button></div>`;
}

/* foto grande vira JPEG de até 1800 px (a tabela continua legível e sobe bem mais rápido); PDF vai como está */
async function prepararArquivo(f){
 const base64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
 if(f.type==='application/pdf'){if(f.size>2.8e6)throw new Error('PDF grande demais (máximo 2,8 MB).');return{mime:f.type,dados:(await base64(f)).split(',')[1]}}
 let img;try{img=await createImageBitmap(f)}catch(e){throw new Error('Não consegui abrir essa imagem.')}
 const k=Math.min(1,1800/Math.max(img.width,img.height)),cv=document.createElement('canvas');
 cv.width=Math.round(img.width*k);cv.height=Math.round(img.height*k);
 const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);c.drawImage(img,0,0,cv.width,cv.height);
 let q=.82,url=cv.toDataURL('image/jpeg',q);while(url.length>2.2e6&&q>.5)url=cv.toDataURL('image/jpeg',q-=.1);
 return{mime:'image/jpeg',dados:url.split(',')[1],url};
}
async function lerEscala(f){
 lendo=true;erroFoto='';lido=null;imported=null;fotoURL='';msg='';render();
 try{
  const a=await prepararArquivo(f);fotoURL=a.url||'';render();
  contarTempo();
  const r=await coord('/escala-api/ler-foto',{metodo:'POST',corpo:{arquivo:{mime:a.mime,dados:a.dados}}});
  lido=r;restam=r.restantes;
 }catch(e){erroFoto=e.message}
 clearInterval(relogio);lendo=false;render();
}
let relogio=0;
function contarTempo(){
 const ini=Date.now();clearInterval(relogio);
 relogio=setInterval(()=>{const e=$('#tempo-lendo');if(e)e.textContent=Math.round((Date.now()-ini)/1000)+' s'},1000);
}
/* a grade conferida vira a mesma planilha que se cola à mão */
function usarLeitura(){
 /* horário de cada turno = o mais comum entre as pessoas dele; o de cada pessoa vai junto */
 const horas={},entradas={},vezes=p=>lido.pessoas.filter(x=>x.g===p.g&&x.entrada===p.entrada).length;
 for(const p of[...lido.pessoas].sort((a,b)=>vezes(b)-vezes(a)))if(p.entrada&&p.saida)horas[p.g]??=deHoras(p.entrada,p.saida);
 for(const p of lido.pessoas)if(p.entrada)entradas[p.nome.replace(/[;,\t]/g,' ').trim()]=p.entrada;
 const linha=p=>[p.nome.replace(/[;,\t]/g,' '),p.g,...p.c].join(';');
 try{
  if(duvidas())throw'Ainda há casas com ? para preencher.';
  if(new Set(lido.pessoas.map(p=>p.nome.trim().toLowerCase())).size<lido.pessoas.length)throw'Há dois nomes iguais. Use nome e sobrenome.';
  csv=['Nome;Turno;'+datasLidas().map(br).join(';'),...lido.pessoas.map(linha)].join('\n');
  imported=parseCSV(csv);imported.turnos=horas;imported.entradas=entradas;imported=receberImportada(imported);corteImportado=0;usoImportado='';erroFoto='';msg='';
 }catch(e){imported=null;erroFoto=String(e)}
 render();
 if(imported)$('[data-act="use"]').scrollIntoView({block:'center'});
}
addEventListener('change',ev=>{
 const t=ev.target,x=t.dataset;
 if(t.id==='arq-foto'){if(t.files[0])lerEscala(t.files[0]);return}
 if(!lido)return;
 if('linicio'in x){if(!t.value)return;const n=datasLidas().length;lido.inicio=t.value;lido.fim=add(t.value,n-1);delete lido.titulo;imported=null;render();return}
 if('lcel'in x){const[i,k]=x.lcel.split('|');lido.pessoas[i].c[k]=t.value=t.value.trim().toUpperCase();t.classList.toggle('duvida',t.value==='?')}
 else if('lnome'in x)lido.pessoas[x.lnome].nome=t.value.trim();
 else if('lturno'in x){const p=lido.pessoas[x.lturno];p.g=t.value;p.entrada=p.saida=''}
 else return;
 imported=null;const n=duvidas(),d=$('#duvidas');if(d){d.textContent=n?`${n} casa(s) com ? precisam ser preenchidas (apague o ? se trabalhou).`:'Nenhuma dúvida marcada. Mesmo assim, confira.';d.className=n?'bad':'mut'}
});
addEventListener('click',ev=>{if(ev.target.closest('[data-foto="conferi"]'))usarLeitura()});
