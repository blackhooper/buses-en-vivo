// Genera las hojas de cuadros. Uso: node generar.js CARPETA_SALIDA   (necesita playwright)
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),LADO=120,E=4.6;
(async()=>{const o=process.argv[2];fs.mkdirSync(o,{recursive:true});const b=await chromium.launch(),p=await b.newPage();await p.goto('file://'+path.resolve(__dirname,'hojas.html'));
for(const t of await p.evaluate(()=>Object.keys(Modelos.TIPOS))){const d=await p.evaluate(([t,l,e])=>hoja(t,l,e),[t,LADO,E]);fs.writeFileSync(`${o}/${t}.png`,Buffer.from(d.split(',')[1],'base64'))}await b.close()})()
