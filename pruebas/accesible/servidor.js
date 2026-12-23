// Servidor de prueba: sirve una copia de la app y simula TransMilenio en vivo con el horario oficial, a una hora inventada.
const http=require('http'),fs=require('fs'),path=require('path'),G=require('gtfs-realtime-bindings').transit_realtime;
const REPO=process.env.BASE||path.join(__dirname,'../../web/'); // de aquí salen el horario y las rutas de los buses simulados
const base=JSON.parse(fs.readFileSync(REPO+'rutas.json')),V=JSON.parse(fs.readFileSync(REPO+'viajes.json')),plan=require(REPO+'viajes.js')(base,V);
const KX=Math.cos(4.65*Math.PI/180)*111320,KY=110574;
const deco=s=>{let i=0,a=0,o=0;const r=[];while(i<s.length){for(const q of [0,1]){let v=0,d=0,c;do{c=s.charCodeAt(i++)-63;v|=(c&31)<<d;d+=5}while(c>=32);const x=v&1?~(v>>1):v>>1;q?o+=x:a+=x}r.push([a/1e5,o/1e5])}return r};
const lin=new Map(),linea=r=>{if(!lin.has(r)){const p=deco(base.rutas[r][4]),m=[0];for(let i=1;i<p.length;i++)m.push(m[i-1]+Math.hypot((p[i][1]-p[i-1][1])*KX,(p[i][0]-p[i-1][0])*KY));lin.set(r,{p,m})}return lin.get(r)};
const sit=new Map(),sitios=p=>{if(!sit.has(p)){const l=linea(plan.P[p][0]);sit.set(p,plan.crecientes(plan.P[p][2]).map(i=>l.m[Math.min(i,l.m.length-1)]))}return sit.get(p)};
const en=(r,s)=>{const l=linea(r);let a=0,b=l.m.length-1;while(b-a>1){const c=a+b>>1;l.m[c]<=s?a=c:b=c}const f=l.m[b]>l.m[a]?(s-l.m[a])/(l.m[b]-l.m[a]):0;return [l.p[a][0]+(l.p[b][0]-l.p[a][0])*f,l.p[a][1]+(l.p[b][1]-l.p[a][1])*f]};
/** Posición de cada bus del horario: segundos del día. tipos: tipos de ruta. */
function buses(fecha,seg,tipos=[1,6]){const t=seg/10,rs=new Set(base.rutas.flatMap((r,i)=>tipos.includes(r[3])?[i]:[]));return plan.enLaCalle(rs,fecha,t,0).map(v=>{const x=(t-v.sale)/v.escala,q=v.perfil;let k=0;while(k<q.length-2&&q[k+1]<=x)k++;const f=q[k+1]>q[k]?Math.max(0,Math.min(1,(x-q[k])/(q[k+1]-q[k]))):0,s=sitios(v.p),m=s[k]+(s[k+1]-s[k])*f;const [lat,lon]=en(v.ruta,m);return {id:v.id,p:v.p,ruta:v.ruta,k,f,m,lat,lon}})}
function servir(dir,puerto,inicio='2026-12-23T07:10:00-05:00',extra={}){dir=path.resolve(dir);const t0=Date.parse(inicio),r0=Date.now(),ahora=()=>t0+(Date.now()-r0);const fecha=new Date(t0-5*36e5).toISOString().slice(0,10);
  const pb=e=>Buffer.from(G.FeedMessage.encode({header:{gtfsRealtimeVersion:'2.0',timestamp:Math.floor(ahora()/1000)-8},entity:e}).finish());let pedidos=0;
  const srv=http.createServer((q,s)=>{const u=decodeURIComponent(q.url.split('?')[0]);
    if(u==='/vivo/positions.pb'){pedidos++;const l=ahora()-8000,seg=(l-5*36e5)%864e5/1000;return s.end(pb(buses(fecha,seg).map((b,i)=>({id:'v'+b.id,vehicle:{trip:{routeId:base.rutas[b.ruta][0]},position:{latitude:b.lat,longitude:b.lon},timestamp:Math.floor(l/1000)-(i%20),vehicle:{id:b.id,licensePlate:'ZZZ'+(100+i%900)}}}))))}
    if(u==='/vivo/alerts.pb')return s.end(pb(['B10','F28','C25'].map((n,i)=>({id:'a'+i,alert:{informedEntity:[{routeId:base.rutas.find(r=>r[1]===n)[0]}],effect:4,cause:10,headerText:{translation:[{text:'Desvío por obras en la Avenida Caracas con calle 26',language:'es'}]},descriptionText:{translation:[{text:'La ruta no se detiene en la estación Calle 26 entre las 9:00 a. m. y las 4:00 p. m.',language:'es'}]}}}))));
    if(u==='/app/lista')return s.end('{"nativo":7}');if(u==='/app/estado')return s.end(JSON.stringify({nativo:7,nfc:'si',nequi:true,puedeAvisar:true,widget:false,viaje:null,transbordo:0,lector:false,voz:'apagada',audifonos:false,dictado:true,...extra}));if(u.startsWith('/app/'))return s.end('{}');if(u.startsWith('/tiles/')){s.writeHead(404);return s.end()}
    const f=path.join(dir,u==='/'?'index.html':u.slice(1));if(!f.startsWith(dir)||!fs.existsSync(f)){s.writeHead(404);return s.end()}
    s.setHeader('content-type',f.endsWith('css')?'text/css':f.endsWith('js')?'text/javascript':f.endsWith('html')?'text/html':f.endsWith('png')?'image/png':'application/json');s.end(f.endsWith('letra-grande.js')?fs.readFileSync(f,'utf8').replace('return r || 1;','return (r || 1) * (window.__letra || 1);'):fs.readFileSync(f))}).listen(puerto);
  return {srv,ahora,t0,pedidos:()=>pedidos}}
/** Letra del sistema: en un WebView de Android el tamaño de letra del celular multiplica todas las letras, también las que están en px, pero no las cajas. */
const LETRA=f=>`(()=>{const F=${f};if(F===1)return;const pone=()=>{for(const h of document.styleSheets){let R;try{R=h.cssRules}catch(e){continue}if(h.__f)continue;h.__f=1;const ve=L=>{for(const r of L){if(r.cssRules&&r.cssRules.length&&!r.style){ve(r.cssRules);continue}const s=r.style;if(!s)continue;for(const k of ['fontSize','lineHeight']){const v=s[k];if(/^[\\d.]+px$/.test(v))s[k]=parseFloat(v)*F+'px'}}};ve(R)}
 const e=document.documentElement;if(!e.dataset.f){e.dataset.f=F}};
 new MutationObserver(pone).observe(document,{childList:true,subtree:true});addEventListener('DOMContentLoaded',pone);addEventListener('load',pone);})()`;
module.exports={servir,buses,base,plan,V,LETRA,KX,KY,linea,sitios,en,REPO};
if(require.main===module){const b=buses('2026-12-23',7*3600+600);console.log('buses troncales y duales a las 7:10',b.length);const c={};b.forEach(x=>c[base.rutas[x.ruta][1]]=(c[base.rutas[x.ruta][1]]||0)+1);console.log(Object.keys(c).length,'rutas');}
