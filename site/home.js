// Home e Suíte Vetorial: modelos de site, áreas da suíte, planos, downloads e o orbe da Valenial AI.
(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
/* links antigos da home que agora moram na página da suíte */
if(location.hash==='#gratis'&&!document.getElementById('gratis'))location.replace('suite.html#gratis');
/* o teste grátis e a promoção somem sozinhos quando o prazo passa */
const agora=Date.now();
if(agora>=Date.parse('2026-12-13T00:00:00-03:00')){$$('.teste').forEach(e=>e.hidden=true);$$('.sem-teste').forEach(e=>e.hidden=false);}
if(agora>=Date.parse('2026-12-17T00:00:00-03:00')){$$('.promo').forEach(e=>e.hidden=true);}
const MOD=[['comida','Comida','Sabor que sai do forno','70% 60%','Adicionar',[['Pizza de pepperoni','54,90'],['Burger da casa','34,90']]],['moda','Moda','Leve, como você','80% 60%','Quero',[['Vestido Brisa','189,90'],['Bolsa Caramelo','149,90']]],['beleza','Beleza','Um tempo só seu','92% 60%','Agendar',[['Cuidado facial','130,00'],['Manicure','45,00']]],['servicos','Serviços','Sua casa em boas mãos','68% 30%','Orçar',[['Visita para orçamento','60,00'],['Elétrica','120,00']]],['loja','Loja de Produtos','Seu próximo favorito','75% 40%','Adicionar',[['Relógio digital','199,90'],['Fones sem fio','159,90']]]];
let atual=0,mexeu=false;
function modelo(i){atual=i;const m=MOD[i],img=$('#m-img');img.src='criar/img/'+m[0]+'-abertura.webp';img.alt='Foto de abertura do modelo '+m[1];img.style.setProperty('--pos',m[3]);$('#m-tag').textContent=m[1];$('#m-tit').textContent=m[2];$('#m-catalogo').replaceChildren(...m[5].map(([nome,preco])=>{const li=document.createElement('li');for(const [tag,txt] of [['span',nome],['b','R$ '+preco],['em',m[4]]]){const e=document.createElement(tag);e.textContent=txt;li.appendChild(e);}return li;}));$$('#ramos button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));}
if($('#ramos')){MOD.forEach((m,i)=>{const b=document.createElement('button');b.type='button';b.dataset.m=i;b.textContent=m[1];$('#ramos').appendChild(b);});modelo(0);}
const calmo=matchMedia('(prefers-reduced-motion:reduce)').matches;
if(!calmo&&$('#ramos'))setInterval(()=>{if(!mexeu)modelo((atual+1)%MOD.length);},4500);
/* contas e downloads: os endereços vêm do config.js */
const V=window.VENUS;
$$('[data-conta]').forEach(a=>{a.href=V.entrar(a.dataset.conta?'conta.html?pacote='+a.dataset.conta:'conta.html');});
if($('#baixar')){$('#dl-android').href=V.baixarAndroid;$('#dl-windows').href=V.baixarWindows;$('#dl-mac').href=V.baixarMac;$('#dl-web').href=V.web;}
let volta;
const FUNDO='main,header,footer,.dock';
function abrirBaixar(de){volta=de;$('#baixar').classList.add('aberto');$$(FUNDO).forEach(e=>e.inert=true);$('#bx-x').focus();}
function fechar(){if(!$('#baixar')||!$('#baixar').classList.contains('aberto'))return;$('#baixar').classList.remove('aberto');$$(FUNDO).forEach(e=>e.inert=false);volta?.focus({preventScroll:true});}
document.addEventListener('click',e=>{if(e.target.id==='baixar'||e.target.closest('#bx-x'))return fechar();const b=e.target.closest('button');if(!b)return;
 if(b.dataset.m){mexeu=true;modelo(+b.dataset.m);}
 else if(b.dataset.area){$$('[data-area]').forEach(x=>x.setAttribute('aria-pressed',x===b));$$('[data-painel]').forEach(x=>x.hidden=x.dataset.painel!==b.dataset.area);}
 else if('abrirBaixar' in b.dataset)abrirBaixar(b);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')fechar();});
/* links antigos de outras páginas e dos apps: abrem a janela de download */
if($('#baixar')&&(location.hash==='#baixar'||location.hash==='#play-protect')){abrirBaixar(null);if(location.hash==='#play-protect')$('#play-protect').open=true;}
/* orbe da Valenial AI */
function orbe(cv,N,tam){const x=cv.getContext('2d'),W=cv.width,c=W/2,pts=[...Array(N)].map((_,i)=>{const y=1-2*(i+.5)/N,r=Math.sqrt(1-y*y),a=i*2.39996;return[Math.cos(a)*r,y,Math.sin(a)*r]});let visto=true;
 new IntersectionObserver(es=>{const v=es[0].isIntersecting;if(v&&!visto){visto=true;requestAnimationFrame(q);}visto=v;}).observe(cv);
 function q(t){const d=calmo?0:t/1000,ang=d*.4,R=W*.37*(calmo?1:1+Math.sin(d*2.6)*.025);x.clearRect(0,0,W,W);const g=x.createRadialGradient(c,c,W*.03,c,c,c);g.addColorStop(0,'rgba(109,63,209,.22)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,W,W);
  const p=pts.map(([a,b,z])=>[c+(a*Math.cos(ang)+z*Math.sin(ang))*R,c+b*R,z*Math.cos(ang)-a*Math.sin(ang)]);const lim=(R*R)*6.5/N;
  x.strokeStyle='rgba(109,63,209,.22)';for(let i=0;i<N;i++)for(let j=i+1;j<Math.min(N,i+26);j++){const dx=p[i][0]-p[j][0],dy=p[i][1]-p[j][1];if(dx*dx+dy*dy<lim){x.beginPath();x.moveTo(p[i][0],p[i][1]);x.lineTo(p[j][0],p[j][1]);x.stroke();}}
  for(const [X,Y,Z] of p){x.fillStyle='rgba(109,63,209,'+(.35+(Z+1)*.32)+')';x.beginPath();x.arc(X,Y,tam*(1+(Z+1)*.7),0,7);x.fill();}if(!calmo&&visto)requestAnimationFrame(q);}
 requestAnimationFrame(q);}
if(calmo)$$('.logo-vindex').forEach(s=>{s.pauseAnimations();s.setCurrentTime(1.2);});
if($('#orbe'))orbe($('#orbe'),190,2.4);
/* entrada suave e menu que acompanha a rolagem */
const obs=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('vi');obs.unobserve(e.target);}}),{threshold:.08});$$('.rev').forEach(e=>obs.observe(e));
/* celular: a barra de baixo sai da frente ao descer a página e na demonstração; volta ao subir */
let antes=scrollY,naDemo=false;
const barra=desce=>{$('.dock').classList.toggle('some',naDemo||desce);};
if($('#demo'))new IntersectionObserver(es=>{naDemo=es[0].isIntersecting;barra(false);},{rootMargin:'-35% 0px -35% 0px'}).observe($('#demo'));
addEventListener('scroll',()=>{const y=scrollY;if(Math.abs(y-antes)<6)return;barra(y>antes&&y>80);antes=y;},{passive:true});
/* o link do Android já abre a resposta */
const abreFaq=()=>{if(location.hash==='#faq-android')$('#faq-android')?.setAttribute('open','');};addEventListener('hashchange',abreFaq);abreFaq();
const ids=['inicio','demo','preco','duvidas'];
if($('#demo'))addEventListener('scroll',()=>{let a=0;ids.forEach((i,k)=>{if(document.getElementById(i).getBoundingClientRect().top<innerHeight*.4)a=k;});$$('.dock a').forEach((l,k)=>l.setAttribute('aria-current',k===a));},{passive:true});
})();
