/* Escala para o mural: folha A4 deitada, no formato de planilha. Imprimir, PDF ou imagem (JPEG).
   Tudo é desenhado no aparelho; nada é enviado. */
const NOMES_DE_CODIGO={X:'Folga',D:'Descanso',FF:'Folga feriado',FFA:'Folga feriado abono',FE:'Férias',FN:'Folga de Natal',FAN:'Folga de Ano Novo',FA:'Falta',AT:'Atestado',AB:'Abono chefia',JE:'Justiça Eleitoral',CB:'Compensa banco'};

/* feriados nacionais do ano; os da cidade o coordenador digita (dd/mm) */
function feriadosDoAno(ano){
 const a=ano%19,b=ano/100|0,c=ano%100,h=(19*a+b-(b/4|0)-((b-((b+8)/25|0)+1)/3|0)+15)%30,l=(32+2*(b%4)+2*(c/4|0)-h-c%4)%7,m=(a+11*h+22*l)/451|0,n=h+l-7*m+114;
 const pascoa=`${ano}-${String(n/31|0).padStart(2,'0')}-${String(n%31+1).padStart(2,'0')}`;
 const r={[add(pascoa,-2)]:'Sexta-feira Santa'};
 for(const[d,nome]of[['01-01','Confraternização'],['04-21','Tiradentes'],['05-01','Dia do Trabalho'],['09-07','Independência'],['10-12','N. Sra. Aparecida'],['11-02','Finados'],['11-15','República'],['11-20','Consciência Negra'],['12-25','Natal']])r[`${ano}-${d}`]=nome;
 return r;
}
function feriadosDe(dias,extras){
 const todos={};for(const ano of new Set(dias.map(d=>+d.slice(0,4)))){Object.assign(todos,feriadosDoAno(ano));
  for(const m of String(extras||'').matchAll(/(\d{1,2})\/(\d{1,2})/g))todos[`${ano}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`]??='Feriado local'}
 return Object.fromEntries(dias.filter(d=>todos[d]).map(d=>[d,todos[d]]));
}

const FOLHA={w:2480,h:1754},POR_FOLHA=24;
const COR={M:'#d6ecff',I:'#d9f5e3',T:'#eadfff',N:'#d3d7f3',X:'#ffe3a8',FE:'#ffd5dc',fds:'#e4e4ea',fer:'#f6b8b8'};
function paginasDaEscala(){
 const dias=range(P0,P1),gente=sorted().filter(e=>dias.some(d=>S.plan[e.id]?.[d])),feriados=feriadosDe(dias,S.feriados);
 const folhas=[];for(let i=0;i<gente.length;i+=POR_FOLHA)folhas.push(gente.slice(i,i+POR_FOLHA));
 return folhas.map((g,i)=>desenharFolha(dias,g,feriados,i+1,folhas.length));
}
function desenharFolha(dias,gente,feriados,pagina,total){
 const cv=document.createElement('canvas');cv.width=FOLHA.w;cv.height=FOLHA.h;
 const c=cv.getContext('2d'),M=50,NOME=370,VAO=14;
 c.fillStyle='#fff';c.fillRect(0,0,FOLHA.w,FOLHA.h);c.textBaseline='middle';
 const texto=(t,x,y,tam,{peso=400,cor='#111',meio=false,max}={})=>{c.font=`${peso} ${tam}px Arial, Helvetica, sans-serif`;c.fillStyle=cor;c.textAlign=meio?'center':'left';c.fillText(t,x,y,max)};
 const caixa=(x,y,w,h,fundo)=>{if(fundo){c.fillStyle=fundo;c.fillRect(x,y,w,h)}c.strokeStyle='#777';c.lineWidth=2;c.strokeRect(x,y,w,h)};
 const lancada=S.pub&&!S.pub.stale;
 texto(`Escala de ${br(P0)}/${P0.slice(0,4)} a ${br(P1)}/${P1.slice(0,4)}`,M,M+28,52,{peso:700});
 texto([S.made&&'Feita por '+S.made,S.released&&'Liberada por '+S.released,lancada?'':'AINDA NÃO LIBERADA',total>1&&`Folha ${pagina} de ${total}`].filter(Boolean).join('  ·  '),M,M+82,28,{cor:'#444'});
 /* colunas: um vão antes de cada segunda-feira separa as semanas */
 const vaos=dias.filter((d,i)=>i&&dow(d)===1).length,L=(FOLHA.w-2*M-NOME-vaos*VAO)/dias.length,xs=[];
 let x=M+NOME;dias.forEach((d,i)=>{if(i&&dow(d)===1)x+=VAO;xs.push(x);x+=L});
 const topo=M+120,CAB=96,A=Math.min(66,Math.floor((1370-topo-CAB)/Math.max(gente.length,1))),fim=topo+CAB+A*gente.length;
 const fundoDoDia=d=>feriados[d]?COR.fer:[0,6].includes(dow(d))?COR.fds:'';
 caixa(M,topo,NOME,CAB,'#d9dbe3');texto('Nome / horário',M+16,topo+CAB/2,30,{peso:700});
 dias.forEach((d,i)=>{caixa(xs[i],topo,L,CAB,fundoDoDia(d)||'#d9dbe3');
  texto(WD[dow(d)],xs[i]+L/2,topo+24,Math.min(24,L*.38),{meio:true,peso:700,max:L-4});
  texto(d.slice(8),xs[i]+L/2,topo+56,Math.min(32,L*.5),{meio:true,peso:700});
  texto(feriados[d]?'FER':d.slice(5,7)+'',xs[i]+L/2,topo+82,18,{meio:true,peso:feriados[d]?700:400,cor:feriados[d]?'#8c0000':'#555'})});
 gente.forEach((e,k)=>{
  const y=topo+CAB+k*A;
  caixa(M,y,NOME,A,k%2?'#f4f4f7':'#fff');
  texto(e.name,M+14,y+A*.34,Math.min(28,A*.46),{peso:700,max:NOME-24});
  texto(`${SN[e.g]} · ${faixa(horario(e))}`,M+14,y+A*.74,Math.min(21,A*.34),{cor:'#555',max:NOME-24});
  dias.forEach((d,i)=>{const v=S.plan[e.id]?.[d],cod=label(e,v);
   caixa(xs[i],y,L,A,!v?fundoDoDia(d):v.c==='W'?(fundoDoDia(d)||COR[turnoDe(e,v)]):v.c==='FE'?COR.FE:COR.X);
   texto(v?cod:'–',xs[i]+L/2,y+A/2,Math.min(30,A*.48,L*.55),{meio:true,peso:isOff(v)?700:400,max:L-6})});
  if(k&&gente[k-1].g!==e.g){c.fillStyle='#222';c.fillRect(M,y-3,NOME,6);dias.forEach((d,i)=>c.fillRect(xs[i],y-3,L,6))}
 });
 /* legenda */
 const usados=new Set(gente.flatMap(e=>dias.map(d=>S.plan[e.id]?.[d]?.c).filter(Boolean)));
 const itens=[...Object.keys(SN).map(g=>['',`${SN[g]} (${times(g)})`,COR[g]]),
  ...['X','D','FF','FFA','FE','FN','FAN','FA','AT','AB','JE','CB'].filter(k=>k==='X'||k==='FF'||k==='FE'||usados.has(k)).map(k=>[k,S.legenda?.[k]||NOMES_DE_CODIGO[k]||'(sem descrição)',k==='FE'?COR.FE:COR.X]),
  ['07','Número = outro horário (em branco = o de sempre)','#fff'],...(gente.some(e=>dias.some(d=>S.plan[e.id]?.[d]?.f))?[['*','Saída ajustada','#fff']]:[]),['','Sábado e domingo',COR.fds],['FER','Feriado',COR.fer]];
 let ly=Math.max(fim+50,1420);texto('Legenda',M,ly,34,{peso:700});ly+=34;
 const LI=(FOLHA.w-2*M)/4;
 itens.forEach(([cod,nome,cor],i)=>{const px=M+(i%4)*LI,py=ly+Math.floor(i/4)*56;caixa(px,py,70,44,cor);texto(cod,px+35,py+22,24,{meio:true,peso:700});texto(nome,px+86,py+22,26,{max:LI-96})});
 const lista=Object.entries(feriados).map(([d,n])=>`${br(d)} ${n}`).join('  ·  ');
 if(lista)texto('Feriados no período: '+lista,M,ly+Math.ceil(itens.length/4)*56+26,26,{max:FOLHA.w-2*M});
 return cv;
}

/* PDF A4 deitado, uma imagem JPEG por folha */
function pdfDeFolhas(folhas){
 const enc=new TextEncoder(),partes=[],pos=[];let tam=0;
 const por=p=>{const b=typeof p==='string'?enc.encode(p):p;partes.push(b);tam+=b.length};
 const obj=(n,corpo,bin)=>{pos[n]=tam;por(`${n} 0 obj\n${corpo}\n`);if(bin){por('stream\n');por(bin);por('\nendstream\n')}por('endobj\n')};
 por('%PDF-1.4\n');
 obj(1,'<</Type/Catalog/Pages 2 0 R>>');
 obj(2,`<</Type/Pages/Count ${folhas.length}/Kids[${folhas.map((_,i)=>`${3+i*3} 0 R`).join(' ')}]>>`);
 folhas.forEach((cv,i)=>{const n=3+i*3,jpg=Uint8Array.from(atob(cv.toDataURL('image/jpeg',.92).split(',')[1]),x=>x.charCodeAt(0)),cmd=enc.encode('q 842 0 0 595 0 0 cm /I Do Q');
  obj(n,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Resources<</XObject<</I ${n+2} 0 R>>>>/Contents ${n+1} 0 R>>`);
  obj(n+1,`<</Length ${cmd.length}>>`,cmd);
  obj(n+2,`<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>`,jpg)});
 const xref=tam,total=3+folhas.length*3;
 por(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({length:total-1},(_,i)=>String(pos[i+1]).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${total}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
 return new Blob(partes,{type:'application/pdf'});
}
function baixarArquivo(nome,url){const a=document.createElement('a');a.href=url;a.download=nome;document.body.append(a);a.click();a.remove()}
const nomeDoArquivo=()=>`escala-${P0}-a-${P1}`;
function imprimirFolhas(folhas){
 document.getElementById('impressao')?.remove();
 const d=document.createElement('div');d.id='impressao';
 const imgs=folhas.map(cv=>{const i=document.createElement('img');i.src=cv.toDataURL('image/jpeg',.92);i.alt='Escala';d.append(i);return i});
 document.body.append(d);
 Promise.all(imgs.map(i=>i.decode().catch(()=>{}))).then(()=>window.print());
}
function exportar(){
 const dias=range(P0,P1),semNome=[...new Set(S.emps.flatMap(e=>dias.map(d=>S.plan[e.id]?.[d]?.c).filter(k=>k&&k!=='W'&&!NOMES_DE_CODIGO[k])))];
 modal(`<h2>Imprimir ou exportar</h2><p class="mut">Folha deitada (paisagem), com a legenda embaixo.</p><img id="previa" class="previa" alt="Como vai sair a escala">
 <label>Feriados da sua cidade (dia/mês)<input id="feriados" value="${esc(S.feriados||'')}" placeholder="ex.: 02/02, 20/09"></label>
 ${semNome.map(k=>`<label>O que significa ${esc(k)}?<input data-sigla="${esc(k)}" maxlength="30" value="${esc(S.legenda?.[k]||'')}"></label>`).join('')}
 <div class="col exportar"><button type="button" class="pri" id="b-imprimir">Imprimir</button><button type="button" id="b-pdf">Baixar PDF</button><button type="button" id="b-jpg">Baixar imagem (JPEG)</button></div>`);
 let folhas=paginasDaEscala();
 const d=$('#dlg'),ver=()=>{folhas=paginasDaEscala();d.querySelector('#previa').src=folhas[0].toDataURL('image/jpeg',.7)};ver();
 d.querySelector('#feriados').onchange=ev=>{S.feriados=ev.target.value.slice(0,200);save();ver()};
 d.querySelectorAll('[data-sigla]').forEach(i=>i.onchange=()=>{(S.legenda??={})[i.dataset.sigla]=i.value.trim();save();ver()});
 d.querySelector('#b-imprimir').onclick=()=>imprimirFolhas(folhas);
 d.querySelector('#b-pdf').onclick=()=>{const u=URL.createObjectURL(pdfDeFolhas(folhas));baixarArquivo(nomeDoArquivo()+'.pdf',u);setTimeout(()=>URL.revokeObjectURL(u),60000)};
 d.querySelector('#b-jpg').onclick=()=>folhas.forEach((cv,i)=>baixarArquivo(nomeDoArquivo()+(folhas.length>1?`-folha-${i+1}`:'')+'.jpg',cv.toDataURL('image/jpeg',.92)));
}
