// Recorre las pantallas con distintos tamaños de letra y anchos, toma fotos y busca textos cortados, tapados o botones que no se pueden tocar.
// También busca botones sin nombre, que un lector de pantalla no puede decir. Con letra grande no se acepta ningún texto cortado.
// Uso: node recorrido.js carpetaWeb carpetaFotos "ancho:letra del celular:tamaño en la app,..."
const {chromium}=require('playwright'),{servir,LETRA,base}=require('./servidor.js'),{leer}=require('./talkback.js'),fs=require('fs');
const [,,dir,fotos,casos='411:1']=process.argv;fs.mkdirSync(fotos,{recursive:true});
const E=base.estaciones.findIndex(x=>/^Terreros/.test(x[0]));
const REVISAR=()=>{ // corre dentro de la página
  const W=innerWidth,H=innerHeight,out=[],nom=e=>(e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/).slice(0,2).join('.'):''));
  const panel=[...document.querySelectorAll('.panel')].reverse().find(p=>!p.hidden&&getComputedStyle(p).display!=='none');
  const visible=e=>{if(panel&&!panel.contains(e))return false;for(let x=e;x&&x!==document.documentElement;x=x.parentElement){const s=getComputedStyle(x);if(s.display==='none'||s.visibility==='hidden'||+s.opacity<.05||x.closest('.leaflet-pane,.leaflet-control'))return false}return true};
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;const cort=new Map();
  while(n=w.nextNode()){const t=n.textContent.trim();if(!t)continue;const e=n.parentElement;if(['SCRIPT','STYLE'].includes(e.tagName)||e.closest('.solo-voz,.con-voz>.voz')||!visible(e))continue;const r=document.createRange();r.selectNodeContents(n);
    for(const c of r.getClientRects()){if(c.width<1||c.height<1)continue;let mal='';
      for(let x=e;x&&x!==document.body;x=x.parentElement){const s=getComputedStyle(x),b=x.getBoundingClientRect();const h=s.overflowX!=='visible',v=s.overflowY!=='visible';
        if(h&&(c.right>b.right+2||c.left<b.left-2)&&!(['auto','scroll'].includes(s.overflowX)&&x.scrollWidth>x.clientWidth+2&&x.classList.contains('tira')))mal='cortado a lo ancho por '+nom(x);
        if(v&&!['auto','scroll'].includes(s.overflowY)&&(c.bottom>b.bottom+3||c.top<b.top-3))mal='cortado a lo alto por '+nom(x);
        if(mal)break;if(x.classList.contains('tira')||s.position==='fixed')break}
      if(!mal&&(c.right>W+2||c.left<-2)&&!e.closest('.tira'))mal='fuera de la pantalla';
      const b=e.closest('button,a,input,select,.placa');if(!mal&&b){const q=b.getBoundingClientRect();if(c.right>q.right+2||c.left<q.left-2||c.bottom>q.bottom+3||c.top<q.top-3)mal='se sale de '+nom(b)}
      if(mal){const k=nom(e)+'|'+mal;(cort.get(k)||cort.set(k,[]).get(k)).push(t.slice(0,40));break}}}
  // texto con puntos suspensivos
  for(const e of document.querySelectorAll('*')){const s=getComputedStyle(e);if((s.textOverflow==='ellipsis'&&e.scrollWidth>e.clientWidth+1||s.webkitLineClamp!=='none'&&e.scrollHeight>e.clientHeight+2)&&visible(e)&&e.textContent.trim()){const k=nom(e)+'|termina en puntos suspensivos';(cort.get(k)||cort.set(k,[]).get(k)).push(e.textContent.trim().slice(0,40))}}
  for(const [k,v] of cort){const [q,m]=k.split('|');out.push({q,m,n:v.length,ej:[...new Set(v)].slice(0,2).join(' / ')})}
  // botones
  const bot=[...document.querySelectorAll('button,a,input,select,summary,[role=button]')].filter(e=>visible(e)&&e.getBoundingClientRect().width>0);let chicos=0,tapados=[];const mc=new Map();
  for(const e of bot){const r=e.getBoundingClientRect();if(r.width<48||r.height<48){chicos++;const k=nom(e)+` ${Math.round(r.width)}x${Math.round(r.height)}`;mc.set(k,(mc.get(k)||0)+1)}
    const x=r.left+r.width/2,y=r.top+r.height/2;if(x<0||x>W||y<0||y>H)continue;let fuera=false;for(let a=e.parentElement;a&&a!==document.body;a=a.parentElement){const s=getComputedStyle(a);if(s.overflowY!=='visible'||s.overflowX!=='visible'){const c=a.getBoundingClientRect();if(x<c.left||x>c.right||y<c.top||y>c.bottom){fuera=true;break}}}if(fuera)continue;const q=document.elementFromPoint(x,y);if(q&&q!==e&&!e.contains(q)&&!q.contains(e))tapados.push(nom(e)+' «'+(e.innerText||e.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ').slice(0,24)+'» tapado por '+nom(q))}
  const cab=document.querySelector('header'),hoja=['viaje','ficha'].map(i=>document.getElementById(i)).find(e=>e&&!e.hidden&&e.getBoundingClientRect().height>0&&visible(e));
  const q={ancho:document.documentElement.scrollWidth>W+1?`la página mide ${document.documentElement.scrollWidth} de ${W}`:'',botones:bot.length,chicos,chicosDetalle:[...mc].slice(0,12),tapados:tapados.slice(0,8)};
  if(cab&&getComputedStyle(cab).display!=='none'&&hoja){const c=cab.getBoundingClientRect(),h=hoja.getBoundingClientRect();q.reparto=`arriba ${Math.round(c.bottom)} px, hoja desde ${Math.round(h.top)} de ${H} (se ven ${Math.round(h.height)} de ${hoja.scrollHeight})`;if(c.bottom>h.top)q.choque=`el encabezado tapa ${Math.round(c.bottom-h.top)} px de la hoja`}
  return {cortes:out,...q}};
(async()=>{
  const S=servir(dir,0);await new Promise(r=>S.srv.listening?r():S.srv.once('listening',r));const url=`http://localhost:${S.srv.address().port}/`;
  const b=await chromium.launch(),todo={};
  for(const caso of casos.split(',')){const [ancho,letra,z=1]=caso.split(':').map(Number);
    const c=await b.newContext({viewport:{width:ancho,height:ancho>=400?860:ancho>=350?740:640},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'es-CO',timezoneId:'America/Bogota',geolocation:{latitude:4.6584,longitude:-74.0620},permissions:['geolocation']}),p=await c.newPage(),errores=[];p.on('pageerror',e=>errores.push(e.message));
    await p.addInitScript(f=>{window.__letra=f},letra);await p.clock.install({time:new Date(S.ahora())});await p.addInitScript(LETRA(letra));
    await p.addInitScript(z=>{localStorage.tamano=JSON.stringify(z);localStorage.porVoz='"pida"'},z);
    const x=base.estaciones[E],d={nombre:'Carrera 13 # 63-20',lat:4.6500,lon:-74.0640,tipo:'Dirección'};
    await p.addInitScript(([l,d,r])=>{if(!localStorage.lugaresFavoritos){localStorage.lugaresFavoritos=JSON.stringify([{...d,nombre:'Casa'},{...l,nombre:'Terreros'}]);localStorage.viajesFavoritos=JSON.stringify([{nombre:'Al trabajo',desde:l,hasta:d}]);localStorage.favoritas=JSON.stringify(r);localStorage.tarjetas=JSON.stringify([{numero:'1010000000000000',saldo:18200,leido:Date.now()}])}},[{nombre:x[0],lat:x[1],lon:x[2],estacion:E,tipo:'Estación de TransMilenio'},d,[base.rutas.find(r=>r[1]==='B12')[0]]]);
    const res=todo[caso]={},w=ms=>p.waitForTimeout(ms),cdp=await c.newCDPSession(p);await cdp.send('Accessibility.enable');let i=0;
    const foto=async(n,larga)=>{i++;await w(350);res[n]=await p.evaluate(REVISAR);res[n].mudos=(await leer(cdp)).filter(x=>x.t.startsWith('(SIN NOMBRE)')).length;await p.screenshot({path:`${fotos}/${ancho}-${letra}-${z}-${String(i).padStart(2,'0')}-${n}.png`})};
    const toca=async(sel,txt)=>{const l=txt?p.locator(sel,{hasText:txt}).first():p.locator(sel).first();await l.evaluate(e=>{e.scrollIntoView({block:'center'});e.click()});await w(400)};
    try{
      await p.goto(url);await p.waitForFunction(()=>document.querySelector('.version')?.textContent);await w(2500);await foto('inicio');
      await toca('#cuando');await foto('inicio-reloj');await toca('#cuando');
      await toca('#verTarjeta');await foto('inicio-tarjeta');await toca('#verAvisos');await foto('inicio-avisos');await toca('#verAjustes');await foto('inicio-ajustes');await toca('#verAjustes');
      await toca('#aDonde');await w(300);await p.fill('#buscarPunto','portal norte');await w(900);await foto('buscar-destino');await toca('#lugares .ir'); await foto('buscar-origen');await toca('#miUbicacion');await w(2500);await foto('opciones');
      if(await p.locator('#viaje .opcion').count()){await p.evaluate(()=>[...document.querySelectorAll('#viaje .opcion')].pop().click());await w(500);await foto('opciones-otra');await toca('#viaje .escogido');await w(400);await foto('opciones-dibujos');await toca('#viaje .dibujos [aria-pressed=true]');await toca('#viaje .opcion[aria-expanded=false]');await w(600);await foto('viaje-pasos');await p.evaluate(()=>{const v=document.getElementById('viaje');v.scrollTop=v.scrollHeight});await foto('viaje-pasos-final');
        await toca('#viaje .fila','Viaje por voz');await w(500);await foto('voz-antes');for(const n of ['voz-2','voz-3','voz-4']){await toca('#sigueVoz');await p.evaluate(()=>{document.getElementById('porVoz').scrollTop=0});await foto(n)}await toca('#dondeVoz');await p.evaluate(()=>{document.getElementById('porVoz').scrollTop=0});await foto('voz-donde');await toca('#ayudaVoz');await foto('voz-ayuda');await p.evaluate(()=>{atras()});await w(2500);await p.evaluate(()=>{alNativo({tipo:'viaje',falla:'avisos'})});await foto('voz-permiso');await p.evaluate(()=>{atras();atras()})}
      await p.evaluate(()=>{atras()});await w(300);await p.evaluate(()=>{if(modo!=='inicio')cambiarModo('inicio')});await w(400);
      await toca('#irBuscar');await p.fill('#buscar','terreros');await w(500);await foto('buscar-parada');await toca('#resultados .ir','Terreros');await w(1800);await foto('estacion');await toca('#ficha .partes button','Vagones');await foto('estacion-vagones');
      await p.evaluate(()=>{const v=document.getElementById('ficha');v.scrollTop=v.scrollHeight*.55});await foto('estacion-vagones-abajo');
      await toca('#ficha .partes button','Próximos');await toca('#ficha .paso');await w(1200);await foto('ruta');await toca('#verHorario');await w(500);await foto('ruta-horario');
      await p.evaluate(()=>cambiarModo('inicio'));await w(300);await toca('#irMapa');await w(800);await foto('mapa');await toca('[data-capa=banos]');await w(500);await foto('mapa-banos');
      await p.evaluate(()=>cambiarModo('inicio'));await w(300);await toca('.mis-favoritos');await foto('favoritos');
      if(await p.locator('#listaOrganizar .campana').count()){await toca('#listaOrganizar .campana');await foto('avisar-salida');await p.evaluate(()=>{document.getElementById('cerrarSalida').click()});await w(200)}await toca('#editarFavoritos');await foto('favoritos-editar');await p.evaluate(()=>atras());await w(200);await p.evaluate(()=>Tarjeta.abrir());await w(500);await foto('tarjeta-acercar');await p.evaluate(()=>{Tarjeta.cerrar();cambiarModo('inicio')});await w(200);await toca('.mis-favoritos');await toca('#listaOrganizar .fila','Al trabajo');await w(2500);await foto('opciones-guardada');
    }catch(e){res.__error=String(e).split('\n')[0]}
    if(errores.length)res.__errores=errores;await c.close();}
  await b.close();S.srv.close();fs.writeFileSync(fotos+'/resultado.json',JSON.stringify(todo,null,1));
  for(const [k,r] of Object.entries(todo)){let c=0;const l=[];for(const [n,v] of Object.entries(r)){if(n.startsWith('__')){l.push('  !! '+n+' '+JSON.stringify(v));continue}const m=v.cortes.reduce((t,x)=>t+x.n,0);c+=m;const y=[];if(v.cortes.length)y.push(...v.cortes.map(x=>`     ${x.q}: ${x.m} (${x.n}) ej. ${x.ej}`));if(v.mudos)y.push(`     ${v.mudos} sin nombre`);if(v.ancho)y.push('     '+v.ancho);if(v.choque)y.push('     '+v.choque);if(v.tapados.length)y.push(...v.tapados.map(t=>'     '+t));if(y.length)l.push(`  ${n}${v.reparto?' ['+v.reparto+']':''}`,...y);else if(v.reparto)l.push(`  ${n} [${v.reparto}]`)}console.log(`\n=== ancho ${k.split(':')[0]}, letra ×${k.split(':')[1]}, app ×${k.split(':')[2]||1}: ${c} textos cortados`);console.log(l.join('\n'))
    const [,letra,z=1]=k.split(':').map(Number),s=Object.entries(r).filter(([n])=>!n.startsWith('__')).map(([,v])=>v);if(r.__error||r.__errores||s.some(v=>v.mudos||v.ancho||v.choque)||letra*z>=1.5&&c)process.exitCode=1}
})().catch(e=>{console.error(e);process.exit(1)});
