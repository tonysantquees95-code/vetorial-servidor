// Criador de sites da Valenial AI: escolher o modelo, personalizar, salvar na conta e publicar.
// O desenho do site e do logo vem de modelos.mjs (o mesmo que o servidor usa na página publicada).
// Todo texto que vem da pessoa ou do servidor passa por esc() antes de entrar no HTML.
import { M, ORIG, FRASES, GRUPOS, CORES, CAPAS, FONTES_T, LOGOS, SIMB, TODOS, ESTILOS, TINTAS, FORMA, NF, MENUS, SUPERFICIES, CANTOS, BOTOES, esc, textosDe, iniciais, prontos, simbolo, meu, marca, paletaDe, capaCss, estiloDe, capaDe, desenharSite, docValido } from "./modelos.mjs";
const $=q=>document.querySelector(q);
function orbe(pronta){const cv=$('#orbe');if(!cv)return;const x=cv.getContext('2d'),N=170,pts=[...Array(N)].map((_,i)=>{const y=1-2*(i+.5)/N,r=Math.sqrt(1-y*y),a=i*2.39996;return[Math.cos(a)*r,y,Math.sin(a)*r]});cv.width=cv.height=600;const calmo=matchMedia('(prefers-reduced-motion:reduce)').matches;const t0=performance.now()-(pronta?2000:0);
 const quadro=t=>{const d=(t-t0)/1000,abre=calmo?1:Math.min(1,d/1.6),e=1-Math.pow(1-abre,3),ang=calmo?0:d*.45,pulso=calmo?1:1+Math.sin(d*3)*.025;x.clearRect(0,0,600,600);const g=x.createRadialGradient(300,300,20,300,300,290);g.addColorStop(0,'rgba(109,63,209,.22)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,600,600);
  const q=pts.map(([a,b,c])=>{const X=a*Math.cos(ang)+c*Math.sin(ang),Z=c*Math.cos(ang)-a*Math.sin(ang),R=(215*pulso)*(e+(1-e)*(1.9+b));return[300+X*R,300+b*R,Z]});
  x.strokeStyle='rgba(109,63,209,.2)';for(let i=0;i<N;i++)for(let j=i+1;j<Math.min(N,i+24);j++){const dx=q[i][0]-q[j][0],dy=q[i][1]-q[j][1];if(dx*dx+dy*dy<3100){x.beginPath();x.moveTo(q[i][0],q[i][1]);x.lineTo(q[j][0],q[j][1]);x.stroke();}}
  for(const [X,Y,Z] of q){x.fillStyle='rgba(109,63,209,'+(.35+(Z+1)*.32)+')';x.beginPath();x.arc(X,Y,2.4+(Z+1)*1.9,0,7);x.fill();}if(!calmo)anim=requestAnimationFrame(quadro);};anim=requestAnimationFrame(quadro);}
const CAPA_NOMES=CAPAS.map(c=>c[0]);
const novo=k=>({t:textosDe(k),itens:M[k].itens.map(p=>({...p})),filtro:'Tudo',pedido:{},capa:'foto',minhaCapa:''});
const dados=Object.fromEntries(Object.keys(M).map(k=>[k,novo(k)]));
const s={etapa:0,k:'comida',nome:'',zap:'',ident:{nome:'',doc:'',endereco:'',contato:''},cor:'orig',menu:'Original',sup:'Original',fonte:'Original',cantos:'Original',botao:'Original',marca:'p:0',aba:'Prontos',ramo:'',mi:'Loja',mf:'0',fundoL:'Degradê',ml:'Ícone e letras',me:'Forte',letras:'',mc1:'#f4a6e0',mc2:'#8b7bff',mc3:'#111016',enviado:'',ver:innerWidth>=900?'computador':'celular',aberto:'Abertura'};
const D=()=>dados[s.k];
function nomeLoja(){return s.nome.trim()||M[s.k].loja;}
const paleta=()=>paletaDe(s.k,s.cor);
/* fotos enviadas: o projeto guarda só o código ("f:..."); aqui fica a imagem de cada código */
const fotos={};
const url=r=>fotos[r]||r;
const logoSpec=()=>({marca:s.marca,enviado:s.enviado,mi:s.mi,mf:s.mf,fundoL:s.fundoL,ml:s.ml,me:s.me,letras:s.letras,mc1:s.mc1,mc2:s.mc2,mc3:s.mc3});
const logoDe=c=>marca(c,{...logoSpec(),url},nomeLoja());
const meuLogo=c=>meu(c,logoSpec(),nomeLoja());
const nomeLogo=()=>{const [t,v]=s.marca.split(':');return t==='p'?LOGOS[+v]:t==='s'?v:t==='meu'?'criado por você':'enviado por você';};
/* prévia isolada, para o estilo do site não se misturar com o do criador */
const raiz=$('#tela').attachShadow({mode:'open'});
raiz.innerHTML='<link rel="stylesheet" href="site.css"><div id="s"></div>';
raiz.querySelector('link').onload=()=>ajustar();
function ajustar(){const a=$('#area'),m=$('#moldura'),t=$('#tela'),pc=s.ver==='computador',W=pc?1100:370,borda=pc?2:10,alt=pc?19:10;
 const aw=a.clientWidth-borda,ah=a.clientHeight-alt;if(aw<20||ah<20)return;
 const k=pc?Math.min(1,aw/W):Math.min(1,aw/W,Math.max(ah/720,Math.min(.52,aw/W)));
 m.className=s.ver;m.style.width=(W*k+borda)+'px';const h=pc?ah:Math.min(ah,760*k);m.style.height=(h+alt)+'px';t.style.width=W+'px';t.style.height=(h/k)+'px';t.style.transform='scale('+k+')';t.dataset.k=k;}
function previa(){const t=$('#tela'),y=t.scrollTop,d=D();raiz.getElementById('s').innerHTML=desenharSite({k:s.k,d,nome:nomeLoja(),url,logo:logoDe(paleta()),estilo:estiloDe(s.cor,s.fonte),capaHtml:capaDe(s.k,d.capa,d.minhaCapa,paleta(),url),menu:s.menu,sup:s.sup,cantos:s.cantos,botao:s.botao,ident:s.ident});t.scrollTop=y;ajustar();barraPedido();}
function rolar(el,suave){if(!el)return;const t=$('#tela'),k=+t.dataset.k||1,y=(el.getBoundingClientRect().top-t.getBoundingClientRect().top)/k+t.scrollTop-80;t.scrollTo({top:Math.max(0,y),behavior:suave?'smooth':'auto'});}
const mostrar=c=>rolar(raiz.querySelector('[data-ed="'+c+'"]'));
function barraPedido(){const n=Object.values(D().pedido).reduce((a,b)=>a+b,0),b=$('#pedido');b.hidden=!n;b.textContent=(s.k==='beleza'?'Ver agendamento':s.k==='servicos'?'Ver orçamento':'Ver pedido')+' ('+n+')';}
/* telas no visual do app */
let volta=null;
function abrir(h){volta=document.activeElement;const c=$('#cena');c.innerHTML='<div class="cartao vidro">'+h+'</div>';c.classList.add('aberta');$('#app').inert=true;(c.querySelector('button')||c).focus();}
function pararVoz(){vez++;som.onended=som.onerror=null;som.pause();cancelAnimationFrame(anim);timers.forEach(clearTimeout);timers=[];}
function fechar(){pararVoz();$('#cena').classList.remove('aberta');$('#app').inert=false;volta?.focus?.({preventScroll:true});}
const mensagem=t=>abrir('<h2>Mensagem pronta</h2><pre>'+esc(t)+'</pre><p>Teste da prévia: nada é enviado. No site publicado, abre o WhatsApp da loja'+(s.zap?' ('+esc(s.zap)+')':'')+'.</p><button class="bt forte" data-fecharcena>Voltar</button>');
function verPedido(){const d=D();let tot=0;const l=Object.keys(d.pedido).filter(i=>d.itens[i]).map(i=>{const p=d.itens[i],q=d.pedido[i];tot+=q*(parseFloat(p.preco.replace(/\./g,'').replace(',','.'))||0);return q+'x '+p.nome+' · R$ '+p.preco;});
 const ini=s.k==='beleza'?'quero agendar:':s.k==='servicos'?'quero um orçamento para:':'quero pedir:';
 abrir('<h2>Sua seleção</h2><pre>'+esc('Olá, '+nomeLoja()+', '+ini+'\n\n'+l.join('\n')+'\n\n'+(s.k==='servicos'?'Valores iniciais, a confirmar.':'Total dos itens: R$ '+tot.toFixed(2).replace('.',',')))+'</pre><p>Teste da prévia: nada é enviado.</p><button class="bt" data-limpar>Limpar seleção</button><button class="bt forte" data-fecharcena>Voltar</button>');}
raiz.addEventListener('click',e=>{const b=e.target.closest('button'),d=D();
 if(!b){const x=e.target.closest('[data-ed]');if(x)editar(x.dataset.ed);return;}
 e.preventDefault();const a=b.dataset;
 if(a.filtro){d.filtro=a.filtro;previa();}
 else if(a.add!==undefined){d.pedido[a.add]=(d.pedido[a.add]||0)+1;previa();}
 else if(a.ir)rolar(raiz.getElementById(a.ir),true);
 else if('contato' in a)mensagem(d.t.saudacao);
 else if(b.closest('form')){const f=b.closest('form');if(f.reportValidity()){const v=new FormData(f);mensagem('Olá, sou '+v.get('n')+'. Preciso de: '+v.get('s')+'. Pode me passar um orçamento?');}}});
raiz.addEventListener('submit',e=>e.preventDefault());
/* tocar num texto da prévia leva ao campo dele */
function editar(c){if(c==='nome'){s.etapa=2;tudo();$('[data-campo="nome"]').focus();return;}
 const g=GRUPOS.find(g=>g[1].some(f=>f[0]===c));if(!g)return;s.etapa=3;s.aberto=g[0];document.body.classList.remove('cheio');tudo();const el=$('[data-t="'+c+'"]');el.scrollIntoView({block:'center'});el.focus({preventScroll:true});}
const op=(k,v,sel,dentro,attr='')=>'<button class="op" data-k="'+k+'" data-v="'+esc(v)+'" aria-pressed="'+sel+'" '+attr+'>'+(dentro??esc(v))+'</button>';
const grupo=(t,k,lista)=>'<h2>'+t+'</h2><div class="grade">'+lista.map(v=>op(k,v,s[k]===v)).join('')+'</div>';
const caixa=c=>'style="background:'+c[1]+';color:'+c[2]+'"';
const fichas=(t,k,lista)=>'<h2>'+t+'</h2><div class="grade">'+lista.map(([v,r])=>op(k,v,String(s[k])===String(v),r)).join('')+'</div>';
const nomes=a=>a.map(v=>[v,esc(v)]);
const tintas=(t,k)=>'<h2>'+t+'</h2><div class="tintas">'+TINTAS.map(h=>op(k,h,s[k]===h,'','style="background:'+h+'" aria-label="Cor '+h+'"')).join('')+'<label class="livre">Outra cor<input type="color" data-tinta="'+k+'" value="'+s[k]+'"></label></div>';
const arquivo=(r,alvo)=>'<label class="bt arquivo">'+r+'<input type="file" accept="image/png,image/jpeg,image/webp" data-envio="'+alvo+'"></label>';
const ERRO='<p id="erro-envio" role="alert"></p>';
const CAMPOS_IDENT=[['nome','Seu nome completo ou nome da empresa',80,''],['doc','CPF ou CNPJ',20,''],['endereco','Endereço',140,''],['contato','E-mail de contato',80,'inputmode="email"']];
function blocoIdent(){return '<details class="bloco"'+(Object.values(s.ident).some(Boolean)?' open':'')+'><summary>Identificação de quem vende</summary><div><div class="aviso">A lei do comércio eletrônico pede esses dados no site. O que você preencher <b>fica público</b> no rodapé. Em caso de dúvida (por exemplo, sobre CPF e endereço de casa), fale com um contador ou advogado.</div>'+CAMPOS_IDENT.map(c=>'<label class="campo">'+c[1]+'<input data-ident="'+c[0]+'" maxlength="'+c[2]+'" autocomplete="off" '+c[3]+' value="'+esc(s.ident[c[0]])+'"></label>').join('')+'<p id="doc-aviso" role="status">'+avisoDoc()+'</p></div></details>';}
const avisoDoc=()=>s.ident.doc.trim()&&!docValido(s.ident.doc)?'Confira o CPF ou CNPJ: ele só aparece no site quando os números conferem.':'';
function etapaTextos(){const d=D();return '<p>Toque num texto da prévia para ir direto ao campo dele. Campo pequeno vazio some do site.</p>'+GRUPOS.filter(g=>!g[2]||g[2]===s.k).map(g=>'<details class="bloco" data-grupo="'+g[0]+'"'+(s.aberto===g[0]?' open':'')+'><summary>'+g[0]+'</summary><div>'+(g[0]==='Abertura'?'<h2>Frases de efeito prontas</h2><div class="frases">'+FRASES[s.k].map((f,i)=>op('frase',i,d.t.titulo===f[0]&&d.t.destaque===f[1],esc(f[0]+' '+f[1]))).join('')+'</div><p>Toque numa frase ou escreva a sua.</p>':'')+g[1].map(([c,r,max])=>'<label class="campo">'+r+(max>60?'<textarea data-t="'+c+'" maxlength="'+max+'">'+esc(d.t[c])+'</textarea>':'<input data-t="'+c+'" maxlength="'+max+'" autocomplete="off" value="'+esc(d.t[c])+'">')+'</label>').join('')+'<button class="bt" data-original="'+g[0]+'">Voltar aos textos originais</button></div></details>').join('');}
function etapaCatalogo(){const d=D();return '<p>O catálogo já vem pronto. Troque só o que quiser.</p>'+d.itens.map((p,i)=>{const c=(campo,r,max,x='')=>'<input data-item="'+i+'" data-c="'+campo+'" aria-label="'+r+' do item '+(i+1)+'" placeholder="'+r+'" maxlength="'+max+'" value="'+esc(p[campo])+'" '+x+'>';
 return '<div class="ed campo"><img src="'+esc(url(p.img))+'" alt=""><div>'+c('nome','Nome',34)+'<div class="duas">'+c('preco','Preço',10,'inputmode="decimal"')+c('categoria','Categoria',18)+'</div></div><div class="inteiro">'+c('desc','Descrição',70)+'<div class="duas">'+arquivo('Trocar foto',i)+(d.itens.length>1?'<button class="bt" data-tirar="'+i+'">Remover</button>':'')+'</div></div></div>';}).join('')+(d.itens.length<12?'<button class="bt" data-mais>Adicionar item</button>':'')+ERRO;}
let abaAntes='Prontos';
function etapaLogo(){const c=paleta();let h='<div class="abas">'+['Prontos','Símbolos','Criar o meu','Enviar'].map(a=>op('aba',a,s.aba===a)).join('')+'</div>';
 if(s.aba==='Prontos')h+='<p>'+LOGOS.length+' formatos com as iniciais da loja.</p><div class="grade">'+LOGOS.map((n,i)=>op('marca','p:'+i,s.marca==='p:'+i,prontos(i,c,nomeLoja())+n,caixa(c))).join('')+'</div>';
 else if(s.aba==='Símbolos'){const r=s.ramo||{comida:'Comida',moda:'Moda',beleza:'Beleza',servicos:'Serviços',loja:'Geral'}[s.k];h+='<h2>Ramo</h2><div class="grade">'+Object.keys(SIMB).map(v=>op('ramo',v,v===r)).join('')+'</div><div class="grade">'+Object.keys(SIMB[r]).map(n=>op('marca','s:'+n,s.marca==='s:'+n,simbolo(n,c)+n,caixa(c))).join('')+'</div>';}
 else if(s.aba==='Criar o meu')h+='<div class="grande" id="grande" '+caixa(c)+'>'+meuLogo(c)+'</div>'+fichas('Composição','ml',nomes(['Ícone e letras','Só ícone','Só letras']))+(s.ml==='Só letras'?'':fichas('Ícone','mi',Object.keys(TODOS).map(k=>[k,'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+TODOS[k]+'</svg>'+k])))+fichas('Formato','mf',[...NF.map((v,i)=>[String(i),'<svg class="ic" viewBox="0 0 64 64" fill="currentColor">'+FORMA(i)+'/></svg>'+v]),['sem','Sem fundo']])+(s.ml==='Só ícone'?'':'<label class="campo">Letras (até 4)<input data-letras maxlength="4" autocomplete="off" placeholder="'+esc(iniciais(nomeLoja()))+'" value="'+esc(s.letras)+'"></label>'+fichas('Estilo das letras','me',nomes(Object.keys(ESTILOS))))+(s.mf==='sem'?'':fichas('Fundo','fundoL',nomes(['Degradê','Cor única','Contorno']))+tintas('Cor do fundo','mc1')+(s.fundoL==='Cor única'?'':tintas('Segunda cor','mc2')))+tintas('Cor do ícone e das letras','mc3');
 else h+='<p>Use um logo que você já tem (PNG, JPG ou WEBP). A imagem é guardada junto com o seu projeto.</p>'+arquivo('Escolher meu logo','logo')+(s.enviado?'<div class="grande" '+caixa(c)+'>'+logoDe(c)+'</div>':'')+ERRO;
 return h;}
function etapaVisual(){const d=D(),c=paleta();const bolas=p=>'<span class="bolas">'+[p[1],p[3],p[4]].map(x=>'<i style="background:'+x+';border:1px solid #fff6"></i>').join('')+'</span>';
 return '<p>"Original" mantém o desenho profissional do modelo.</p><h2>Cores</h2><div class="grade">'+op('cor','orig',s.cor==='orig',bolas(ORIG[s.k])+'Original')+CORES.map((p,i)=>op('cor',i,s.cor===i,bolas(p)+p[0])).join('')+'</div><h2>Fundo da abertura</h2><div class="grade">'+op('capa','foto',d.capa==='foto','<span class="mini" style="background:url('+M[s.k].capa+') center/cover"></span>Foto do modelo')+(d.minhaCapa?op('capa','minha',d.capa==='minha','<span class="mini" style="background:url('+esc(url(d.minhaCapa))+') center/cover"></span>Minha foto'):'')+CAPA_NOMES.map((n,i)=>op('capa',i,d.capa===String(i),'<span class="mini" style="background:'+capaCss(i,c)+','+c[1]+'"></span>'+n)).join('')+'</div>'+arquivo('Usar a minha foto na abertura','capa')+ERRO+grupo('Menu','menu',MENUS)+(s.menu==='Lateral'?'<p>O menu lateral aparece na tela de computador. No celular, ele fica no alto.</p>':'')+grupo('Material','sup',SUPERFICIES)+grupo('Letra dos títulos','fonte',Object.keys(FONTES_T))+grupo('Cantos','cantos',CANTOS)+grupo('Botões','botao',BOTOES);}
const ETAPAS=[
 ['Monte à vontade',()=>'<p>Escolha um dos 5 modelos prontos e deixe com a sua cara, vendo cada mudança na hora.</p><div class="aviso"><b>Antes de começar, saiba:</b><ul><li>Para publicar, é preciso entrar na Valenial AI com a mesma conta.</li><li>Os 7 dias de teste começam na sua primeira entrada na Valenial AI.</li><li>Depois dos 7 dias, sem assinatura, o site <b>pausa</b>. O projeto fica salvo por 90 dias e volta quando você assinar.</li><li>Assinatura: <b>R$ 49,90/mês</b>. Você só assina se quiser.</li></ul></div>'],
 ['Seu Vetorial ID',etapaConta],
['Escolha o modelo',()=>'<div class="modelos">'+Object.keys(M).map(k=>op('k',k,s.k===k,'<img src="'+M[k].capa+'" alt="">'+M[k].aba)).join('')+'</div><label class="campo">Nome da loja<input data-campo="nome" maxlength="32" autocomplete="off" placeholder="'+esc(M[s.k].loja)+'" value="'+esc(s.nome)+'"></label><label class="campo">WhatsApp da loja<input data-campo="zap" inputmode="tel" maxlength="20" autocomplete="off" placeholder="(00) 00000-0000" value="'+esc(s.zap)+'"></label>'+blocoIdent()],
 ['Frases e textos',etapaTextos],
 ['Seu catálogo',etapaCatalogo],
 ['Escolha o logo',etapaLogo],
 ['Deixe com a sua cara',etapaVisual],
  ['Publicar o site',etapaPublicar]];
const FIM=ETAPAS.length-1;
/* Valenial AI, com voz gravada */
let anim=0,timers=[],vez=0;const som=new Audio();
const FALAS=['Olá! Seja bem-vindo. Eu sou a Valenial AI, sua assistente com inteligência artificial.','Vi o seu projeto, e a loja NOME está com um visual lindo!','Comigo, você cuida do catálogo e cria materiais para divulgar.','Vamos publicar o seu site e experimentar juntos?'];
const legenda=i=>{const el=$('#fala');if(el)el.textContent=FALAS[i].replace('NOME',()=>nomeLoja());};
function botaoFinal(){const a=$('#cena-acoes');if(!a)return;const V=window.VENUS,pc=/Windows/.test(navigator.userAgent),ios=/iPhone|iPad/.test(navigator.userAgent);
 const baixar=ios?'':'<a class="bt forte" href="'+esc(pc?V.baixarWindows:V.baixarAndroid)+'">Baixar a Valenial AI'+(pc?' para Windows':'')+'</a>';
 a.innerHTML=baixar+'<a class="bt'+(ios?' forte':'')+'" href="'+esc(V.web)+'" target="_blank" rel="noopener">Usar pela web</a><button class="bt" data-jaentrei>Já entrei na Valenial AI</button><button class="bt" data-som>Ouvir a Valenial AI de novo</button><button class="bt" data-fecharcena>Voltar ao projeto</button>';}
function tocar(i,v){if(v!==vez)return;legenda(i);let foi=false;const prox=()=>{if(v!==vez||foi)return;foi=true;if(i<3)timers.push(setTimeout(()=>tocar(i+1,v),350));else botaoFinal();};
 const semSom=()=>{if(v!==vez)return;const a=$('#aviso-som');if(a)a.textContent='O som não tocou. Toque em "Ouvir a Valenial AI".';timers.push(setTimeout(prox,3600));};
 som.onended=prox;som.onerror=semSom;som.src='voz'+(i+1)+'.mp3';som.play().catch(semSom);}
function apresentar(){pararVoz();const v=vez,c=$('#cena');$('#app').inert=true;c.classList.add('aberta');c.innerHTML='<canvas id="orbe" aria-hidden="true"></canvas><p id="fala" aria-live="polite"></p><p id="aviso-som" style="font-size:13px;color:#bdb8d8"></p><div class="acoes" id="cena-acoes"><button class="bt" data-som>Ouvir a Valenial AI</button><button class="bt" data-pularcena>Pular apresentação</button></div>';orbe();tocar(0,v);c.querySelector('button').focus();}
const redesenhar=()=>{previa();const g=$('#grande');if(g)g.innerHTML=meuLogo(paleta());};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.k){const k=d.k,v=d.v;
  if(k==='ver'){s.ver=v;ferr();previa();return;}
  if(k==='frase')[D().t.titulo,D().t.destaque]=FRASES[s.k][+v];
  else if(k==='capa')D().capa=v;
  else if(k==='cor')s.cor=v==='orig'?v:+v;
  else if(k==='k'){s.k=v;s.ramo='';s.aberto='Abertura';}
  else s[k]=v;
  if(k==='aba'&&s.aba!==abaAntes){if(v==='Criar o meu')s.marca='meu';if(v==='Enviar'&&s.enviado)s.marca='env';abaAntes=v;}
  tudo(true);if(['k','marca','frase','capa'].includes(k))$('#tela').scrollTop=0;
  $('#opcoes [data-k="'+k+'"][aria-pressed="true"]')?.focus({preventScroll:true});}
 else if(b.id==='pedido')verPedido();
 else if('cheio' in d){document.body.classList.toggle('cheio');ferr();ajustar();}
 else if('voltar' in d){s.etapa--;tudo();}
 else if('seguir' in d)seguir(b);
 else if('entrar' in d)entrar();
 else if('sair' in d)sair();
 else if(d.antigo)abrirAntigo(d.antigo);
 else if('publicar' in d)publicar(b);
 else if('conhecer' in d){volta=b;apresentar();}
 else if('jaentrei' in d)jaEntrei();
 else if('copiar' in d)copiar(b);
 else if('tirardoar' in d)abrir('<h2>Tirar o site do ar?</h2><p>O endereço deixa de abrir. O projeto continua salvo e você pode publicar de novo.</p><button class="bt forte" data-fecharcena>Manter no ar</button><button class="bt" data-despublicar>Tirar do ar</button>');
 else if('despublicar' in d)despublicar();
 else if('original' in d){const o=textosDe(s.k);GRUPOS.find(g=>g[0]===d.original)[1].forEach(f=>D().t[f[0]]=o[f[0]]);tudo(true);}
 else if('mais' in d){D().itens.push({nome:'Novo item',categoria:D().itens[0].categoria,desc:'Descreva o item.',preco:'29,90',img:M[s.k].itens[D().itens.length%M[s.k].itens.length].img});D().filtro='Tudo';tudo(true);}
 else if('tirar' in d){D().itens.splice(+d.tirar,1);D().pedido={};D().filtro='Tudo';tudo(true);}
 else if('limpar' in d){D().pedido={};fechar();previa();}
 else if('pularcena' in d){pararVoz();orbe(true);legenda(3);botaoFinal();}
 else if('som' in d)apresentar();
 else if('fecharcena' in d)fechar();
 if(!('entrar' in d||'seguir' in d||'publicar' in d||'sair' in d))agendarSalvar();});
document.addEventListener('toggle',e=>{const g=e.target.dataset?.grupo;if(!g)return;if(e.target.open){s.aberto=g;document.querySelectorAll('details[data-grupo]').forEach(x=>{if(x!==e.target)x.open=false;});}else if(s.aberto===g)s.aberto='';},true);
document.addEventListener('focusin',e=>{const d=e.target.dataset||{};if(d.t)mostrar(d.t);else if(d.item!==undefined){D().filtro='Tudo';previa();rolar(raiz.querySelectorAll('.item')[+d.item]);}else if(d.campo==='nome')$('#tela').scrollTop=0;});
document.addEventListener('input',e=>{const t=e.target,d=t.dataset;
 if(d.ident){s.ident[d.ident]=t.value;$('#doc-aviso').textContent=avisoDoc();previa();}
 if(d.campo){s[d.campo]=t.value;previa();}
 else if(d.t){D().t[d.t]=t.value;previa();mostrar(d.t);document.querySelectorAll('[data-k="frase"]').forEach(b=>{const f=FRASES[s.k][+b.dataset.v];b.setAttribute('aria-pressed',D().t.titulo===f[0]&&D().t.destaque===f[1]);});}
 else if(d.item!==undefined){const p=D().itens[+d.item];p[d.c]=t.value;if(d.c==='categoria')D().filtro='Tudo';previa();}
 else if('letras' in d){s.letras=t.value;redesenhar();}
 else if(d.tinta){s[d.tinta]=t.value;redesenhar();}
 else if('conferi' in d){conferi=t.checked;return;}
 agendarSalvar();});
/* ---------- conta, salvar e publicar ---------- */
const API=window.VENUS.api;
const CHAVE='criar.token';
let token='',estado=null,conferi=false,ultimoSalvo='',fila=Promise.resolve(),relogio=0,recado='',noApp=false,lojaDoApp='';
const guardado=k=>{try{return localStorage.getItem(k)||'';}catch(e){return '';}};
const guardar=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k);}catch(e){}};
const avisar=t=>{$('#estado').textContent=t;};
async function pedir(caminho,{metodo='GET',corpo}={}){
 let r;try{r=await fetch(API+caminho,{method:metodo,headers:{'content-type':'application/json',authorization:'Bearer '+token},body:corpo?JSON.stringify(corpo):undefined});}
 catch(e){throw Object.assign(new Error('Sem conexão. Confira a internet e tente de novo.'),{status:0});}
 const j=await r.json().catch(()=>({}));
 if(!r.ok){if(r.status===401){token='';estado=null;guardar(CHAVE,'');}throw Object.assign(new Error(r.status===401?'Sua entrada venceu. Entre de novo com o Vetorial ID.':j.error||'Não deu certo. Tente de novo.'),{status:r.status,codigo:j.codigo});}
 return j;}
const projetoAtual=()=>{const d=D();return {modelo:s.k,nome:s.nome,zap:s.zap,t:d.t,itens:d.itens,capa:d.capa,minhaCapa:d.minhaCapa,cor:s.cor,fonte:s.fonte,menu:s.menu,sup:s.sup,cantos:s.cantos,botao:s.botao,logo:logoSpec(),ident:{...s.ident}};};
function aplicar(p){s.k=p.modelo;Object.assign(s,{nome:p.nome,zap:p.zap,cor:p.cor,fonte:p.fonte,menu:p.menu,sup:p.sup,cantos:p.cantos,botao:p.botao},p.logo);s.ident={nome:'',doc:'',endereco:'',contato:'',...p.ident};
 const d=dados[p.modelo];Object.assign(d,{t:{...textosDe(p.modelo),...p.t},itens:p.itens.map(x=>({...x})),capa:p.capa,minhaCapa:p.minhaCapa,filtro:'Tudo',pedido:{}});}
const receber=r=>{estado={...estado,...r};};
/* um salvamento de cada vez; só envia quando algo mudou */
function salvar(){clearTimeout(relogio);
 const tarefa=async()=>{if(!token||!estado)return false;const corpo=JSON.stringify(projetoAtual());if(corpo===ultimoSalvo)return true;
  avisar('Salvando…');try{receber(await pedir('/criador/projeto',{metodo:'PUT',corpo:{projeto:JSON.parse(corpo)}}));ultimoSalvo=corpo;avisar('Projeto salvo na sua conta');return true;}
  catch(e){avisar('Não salvou: '+e.message);recado=e.message;return false;}};
 fila=fila.then(tarefa,tarefa);return fila;}
function agendarSalvar(){if(!token||!estado||s.etapa<2||(!estado.projeto&&!ultimoSalvo&&s.etapa<3))return;clearTimeout(relogio);relogio=setTimeout(salvar,2500);}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&s.etapa>=3)salvar();});
async function carregar(){const r=await pedir('/criador/projeto');Object.assign(fotos,r.fotos||{});delete r.fotos;estado=r;
 if(r.projeto){aplicar(r.projeto);ultimoSalvo=JSON.stringify(projetoAtual());avisar('Projeto salvo na sua conta');return true;}
 avisar('Você entrou como '+r.conta.email);return false;}
async function aoEntrar(t){token=t;if(!noApp)guardar(CHAVE,t);
 try{const tinha=await carregar();recado='';s.etapa=tinha?FIM:2;tudo();}catch(e){recado=e.message;tudo();}}
function entrar(){recado='';
 const janela=window.open(API+'/id?plataforma=web&nome='+encodeURIComponent('Criador de sites'),'vetorial-id','width=460,height=720');
 /* sem janela (bloqueada): vai e volta pela mesma aba */
 if(!janela){location.href=API+'/id?voltar='+encodeURIComponent(location.origin+location.pathname);return;}
 const origem=new URL(API).origin;
 const ouvir=e=>{if(e.origin!==origem||e.source!==janela||typeof e.data?.vetorialId!=='string')return;window.removeEventListener('message',ouvir);janela.close();aoEntrar(e.data.vetorialId);};
 window.addEventListener('message',ouvir);}
function sair(){token='';estado=null;ultimoSalvo='';guardar(CHAVE,'');location.reload();}
async function iniciar(){
 /* o token que a Valenial AI (ou o login) manda fica depois do # e sai do endereço na hora */
 const h=new URLSearchParams(location.hash.slice(1)),doApp=h.get('t'),doLogin=h.get('vid');
 noApp=!!doApp;lojaDoApp=/^[a-f0-9]{6,32}$/.test(h.get('l')||'')?h.get('l'):'';if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 token=doApp||doLogin||guardado(CHAVE)||(location.origin===new URL(API,location.href).origin?guardado('vid_token'):'');
 tudo();if(!token)return;if(doLogin)guardar(CHAVE,token);
 avisar('Abrindo o seu projeto…');
 try{if(await carregar())s.etapa=FIM;else if(noApp||doLogin)s.etapa=2;tudo();}catch(e){avisar(e.message);tudo();}}
function etapaConta(){const r='<p id="recado" role="alert">'+esc(recado)+'</p>';
 if(estado)return '<p>Você entrou como <b>'+esc(estado.conta.email)+'</b>. O projeto é salvo nessa conta.</p>'+(noApp?'':'<button class="bt" data-sair>Entrar com outra conta</button>')+r;
 return '<p>Uma conta para guardar o projeto e abrir na Valenial AI. Se você já tem, é só entrar.</p><p>Criar o site pela página <b>não começa</b> os 7 dias de teste.</p>'+r;}
const data=t=>new Date(t).toLocaleDateString('pt-BR');
const digitos=t=>String(t).replace(/\D/g,'').length;
function faltas(){const f=[];if(!s.nome.trim())f.push('o nome da loja (etapa Escolha o modelo)');if(digitos(s.zap)<10)f.push('o WhatsApp com DDD (etapa Escolha o modelo)');
 const com=D().itens.filter(p=>p.nome.trim());if(!com.length)f.push('pelo menos um item no catálogo');else if(com.some(p=>!/\d/.test(p.preco)))f.push('o preço de todos os itens');return f;}
function alertas(){const d=D(),ex=M[s.k].itens;const iguais=d.itens.filter(p=>ex.some(x=>x.nome===p.nome&&x.preco===p.preco)).length,ilus=d.itens.filter(p=>p.img.startsWith('img/')).length;const a=[];
 if(iguais)a.push('<li><b>'+iguais+'</b> '+(iguais>1?'itens ainda estão':'item ainda está')+' com o nome e o preço do exemplo.</li>');
 if(ilus)a.push('<li><b>'+ilus+'</b> '+(ilus>1?'fotos do catálogo são ilustrativas':'foto do catálogo é ilustrativa')+'. No site, aparece o aviso "imagem ilustrativa".</li>');
 if(!s.ident.nome.trim()||!docValido(s.ident.doc)||!s.ident.endereco.trim()||!s.ident.contato.trim())a.push('<li>A identificação de quem vende está incompleta (etapa Escolha o modelo).</li>');
 return a.length?'<div class="aviso"><b>Dê uma olhada:</b><ul>'+a.join('')+'</ul></div>':'';}
const podePublicar=()=>!!(estado&&estado.situacao&&estado.situacao.entrouNaVenus&&estado.situacao.venus);
const semAssinatura=()=>!!(estado&&estado.situacao&&estado.situacao.entrouNaVenus&&!estado.situacao.venus);
function etapaPublicar(){const st=estado?.situacao,f=faltas();
 if(!estado)return '<p>Entre com o seu Vetorial ID para guardar e publicar o projeto.</p><button class="bt forte" data-entrar>Entrar com Vetorial ID</button><p id="recado" role="alert">'+esc(recado)+'</p>';
 let h='';
 if(estado.publicado){h+=st.noAr?'<p>Seu site está <b>no ar</b>:</p>':'<div class="aviso"><b>Seu site está pausado.</b> Ele volta sozinho quando você assinar.'+(st.apagaEm?' O projeto fica salvo até '+data(st.apagaEm)+'.':'')+'</div>';
  h+='<p class="link">'+esc(estado.link)+'</p><div class="acoes"><button class="bt" data-copiar>Copiar link</button><a class="bt" href="'+esc(estado.link)+'" target="_blank" rel="noopener">Ver meu site</a><button class="bt" data-tirardoar>Tirar do ar</button></div>';
  if(estado.mudancasPendentes)h+='<p><b>Há mudanças salvas que ainda não estão no site.</b></p>';}
 else if(st&&st.apagaEm&&semAssinatura())h+='<p>O projeto fica salvo até '+data(st.apagaEm)+'.</p>';
 h+='<div class="aviso">'+esc(nomeLoja())+' · modelo '+esc(M[s.k].aba)+' · logo '+esc(nomeLogo())+'</div>';
 if(f.length)h+='<div class="aviso"><b>Para publicar, falta:</b><ul>'+f.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>';
 if(podePublicar()){if(!estado.publicado||estado.mudancasPendentes)h+=alertas()+'<label class="confere"><input type="checkbox" data-conferi'+(conferi?' checked':'')+'><span>Conferi os preços, os itens e as fotos. Está tudo certo para os meus clientes.</span></label>';}
 else if(semAssinatura())h+='<p>Seu teste terminou. Com a assinatura (<b>R$ 49,90/mês</b>) o site volta ao ar. O projeto continua salvo.</p><a class="bt" href="../conta.html" target="_blank" rel="noopener">Ver a assinatura</a>';
 else h+='<p>Falta um passo: entrar na <b>Valenial AI</b> com esta mesma conta. Os 7 dias de teste começam nessa primeira entrada.</p>';
 return h+'<p id="recado" role="alert">'+esc(recado)+'</p>';}
function rotuloFinal(){if(!estado)return null;if(podePublicar())return estado.publicado?(estado.mudancasPendentes?['publicar','Publicar as mudanças']:null):['publicar','Publicar meu site'];
 return semAssinatura()?null:['conhecer','Conhecer a Valenial AI'];}
async function publicar(bt){recado='';const f=faltas();
 if(f.length){recado='Ainda falta: '+f.join('; ')+'.';tudo(true);return;}
 if(!conferi){recado='Marque que você conferiu os preços, os itens e as fotos.';tudo(true);$('[data-conferi]')?.scrollIntoView({block:'center'});return;}
 bt.disabled=true;if(!(await salvar())){tudo(true);return;}
 try{receber(await pedir('/criador/publicar',{metodo:'POST',corpo:{conferi:true}}));conferi=false;tudo();abrir('<h2>Seu site está no ar</h2><p class="link">'+esc(estado.link)+'</p><button class="bt" data-copiar>Copiar link</button><button class="bt forte" data-fecharcena>Pronto</button>');}
 catch(e){recado=e.message;tudo(true);}}
async function despublicar(){fechar();try{receber(await pedir('/criador/despublicar',{metodo:'POST',corpo:{}}));}catch(e){recado=e.message;}tudo(true);}
async function jaEntrei(){fechar();recado='';await salvar();
 try{const r=await pedir('/criador/projeto');delete r.fotos;receber(r);if(!r.situacao.entrouNaVenus)recado='Ainda não vi a sua entrada na Valenial AI. Entre nela com este mesmo e-mail e toque de novo.';}catch(e){recado=e.message;}
 s.etapa=FIM;tudo();}
async function copiar(bt){try{await navigator.clipboard.writeText(estado.link);bt.textContent='Link copiado';}catch(e){bt.textContent='Segure o link para copiar';}}
async function seguir(bt){recado='';
 if(s.etapa===1&&!estado){entrar();return;}
 if(s.etapa===FIM){const r=rotuloFinal();if(!r)return;if(r[0]==='publicar')publicar(bt);else{volta=bt;apresentar();}return;}
 s.etapa++;tudo();$('#tela').scrollTop=0;if(s.etapa>=3)salvar().then(()=>{if(s.etapa===FIM)tudo(true);});}
/* ---------- fotos enviadas ---------- */
const MAX_TEXTO=340000;
function reduzir(im,maior,transparente){
 for(const [lado,q] of [[maior,.84],[maior,.7],[maior*.8,.7],[maior*.62,.66],[maior*.45,.62]]){
  const z=Math.min(1,lado/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(im.width*z));cv.height=Math.max(1,Math.round(im.height*z));cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
  let x=cv.toDataURL('image/webp',q);
  /* aparelhos sem WEBP devolvem PNG: foto vira JPEG; logo continua PNG para não perder o fundo transparente */
  if(!x.startsWith('data:image/webp')&&!transparente)x=cv.toDataURL('image/jpeg',q);
  if(x.length<=MAX_TEXTO)return x;}
 return '';}
const erroEnvio=t=>{const x=$('#erro-envio');if(x){x.textContent=t;x.scrollIntoView({block:'nearest'});}};
document.addEventListener('change',e=>{const k=e.target.dataset.envio,f=e.target.files&&e.target.files[0];if(k===undefined||!f)return;e.target.value='';const ramo=s.k,item=dados[ramo].itens[k],ruim='Não consegui abrir essa imagem. Use PNG, JPG ou WEBP de até 15 MB.';
 if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>15e6)return erroEnvio(ruim);const u=URL.createObjectURL(f),im=new Image();im.onerror=()=>{URL.revokeObjectURL(u);erroEnvio(ruim);};
 im.onload=async()=>{const x=reduzir(im,k==='logo'?400:k==='capa'?1280:900,k==='logo');URL.revokeObjectURL(u);if(!x)return erroEnvio(ruim);
  erroEnvio('Enviando a foto…');
  try{const {foto}=await pedir('/criador/foto',{metodo:'POST',corpo:{dados:x}});fotos[foto]=x;
   if(k==='logo'){s.enviado=foto;s.marca='env';}else if(k==='capa'){dados[ramo].minhaCapa=foto;dados[ramo].capa='minha';}else if(item)item.img=foto;tudo(true);salvar();}
  catch(err){erroEnvio(err.message);}};im.src=u;});
/* ---------- telas do criador ---------- */
function ferr(){$('#ferr').innerHTML='<b>Prévia ao vivo</b>'+op('ver','celular',s.ver==='celular','Celular')+op('ver','computador',s.ver==='computador','Computador')+'<button class="op" data-cheio aria-pressed="false">'+(document.body.classList.contains('cheio')?'Voltar':'Ampliar')+'</button>';}
/* dentro da Valenial AI, quem tem site das versões anteriores continua chegando ao editor dele */
function sitesAntigos(){const a=estado&&estado.antigos;if(!noApp||!a||!(a.meuSite||a.vitrine)||(s.etapa!==2&&s.etapa!==FIM))return '';
 return '<div class="aviso"><b>Você já tem um site da versão anterior.</b> Ele continua no ar, do jeito que está.<div class="acoes">'+(a.meuSite?'<button class="bt" data-antigo="meu">Editar o Meu site</button>':'')+(a.vitrine?'<button class="bt" data-antigo="vitrine">Editar o outro site</button>':'')+'</div></div>';}
function abrirAntigo(qual){location.href=(qual==='meu'?'../site/editor':'../vitrine/')+'#t='+encodeURIComponent(token)+(lojaDoApp?'&l='+lojaDoApp:'')+(qual==='meu'?'':'&app=venus');}
function opcoes(manter){const o=$('#opcoes'),y=o.scrollTop;o.innerHTML='<h1>'+ETAPAS[s.etapa][0]+'</h1>'+ETAPAS[s.etapa][1]()+sitesAntigos();o.scrollTop=manter?y:0;
 const botao=s.etapa===FIM?rotuloFinal()?.[1]:s.etapa===1&&!estado?'Entrar com Vetorial ID':s.etapa===0?'Começar':'Continuar';
 $('#rodape').innerHTML=(s.etapa?'<button class="bt" data-voltar>Voltar</button>':'')+(botao?'<button class="bt forte" data-seguir>'+botao+'</button>':'');
 $('#rodape').hidden=!$('#rodape').innerHTML;
 $('#barra i').style.width=((s.etapa+1)/ETAPAS.length*100)+'%';}
function tudo(manter){opcoes(manter);ferr();previa();}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#cena').classList.contains('aberta'))fechar();else if(document.body.classList.contains('cheio')){document.body.classList.remove('cheio');ferr();ajustar();}}});
new ResizeObserver(ajustar).observe($('#area'));
/* orbe da Valenial AI no topo: o mesmo desenho de constelação da apresentação, em tamanho pequeno */
(()=>{const cv=document.getElementById('orbe-topo'),x=cv.getContext('2d'),N=70,calmo=matchMedia('(prefers-reduced-motion:reduce)').matches;
const pts=[...Array(N)].map((_,i)=>{const y=1-2*(i+.5)/N,r=Math.sqrt(1-y*y),a=i*2.39996;return[Math.cos(a)*r,y,Math.sin(a)*r]});
const quadro=t=>{const d=calmo?0:t/1000,ang=d*.45,R=56*(calmo?1:1+Math.sin(d*3)*.03);x.clearRect(0,0,132,132);const g=x.createRadialGradient(66,66,4,66,66,66);g.addColorStop(0,'rgba(109,63,209,.28)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,132,132);
const q=pts.map(([a,b,c])=>[66+(a*Math.cos(ang)+c*Math.sin(ang))*R,66+b*R,c*Math.cos(ang)-a*Math.sin(ang)]);
x.strokeStyle='rgba(109,63,209,.32)';x.lineWidth=1.2;for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){const dx=q[i][0]-q[j][0],dy=q[i][1]-q[j][1];if(dx*dx+dy*dy<420&&Math.abs(q[i][2]-q[j][2])<.5){x.beginPath();x.moveTo(q[i][0],q[i][1]);x.lineTo(q[j][0],q[j][1]);x.stroke();}}
for(const [X,Y,Z] of q){x.fillStyle='rgba(109,63,209,'+(.45+(Z+1)*.27)+')';x.beginPath();x.arc(X,Y,1.8+(Z+1)*1.5,0,7);x.fill();}if(!calmo)requestAnimationFrame(quadro);};requestAnimationFrame(quadro);})();
iniciar();
