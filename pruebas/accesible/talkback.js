const ROL={button:'botón',link:'enlace',searchbox:'campo de búsqueda',textbox:'campo de texto',combobox:'lista',checkbox:'casilla',switch:'interruptor',DisclosureTriangle:'desplegable'};
/** Lo que TalkBack recorre deslizando el dedo en un WebView. Sigue las reglas de Chromium para Android (browser_accessibility_android.cc):
 *  un botón es una sola cosa; una caja que solo tiene texto, también; un título o algo con foco, si adentro no hay nada con foco; lo demás se recorre por dentro. */
async function leer(cdp){const {nodes}=await cdp.send('Accessibility.getFullAXTree');const m=new Map(nodes.map(n=>[n.nodeId,n])),out=[];const val=(n,k)=>(n.properties||[]).find(p=>p.name===k)?.value?.value,rol=n=>n.role?.value,limpio=t=>(t||'').replace(/\s+/g,' ').trim();
  const hijos=n=>(n.childIds||[]).flatMap(id=>{const h=m.get(id);return !h||rol(h)==='InlineTextBox'?[]:h.ignored?hijos(h):[h]});
  const CONTROL=['button','searchbox','textbox','combobox','checkbox','switch','DisclosureTriangle','option','menuitem','slider','radio'],conFoco=n=>val(n,'focusable')===true;
  const texto=n=>rol(n)==='StaticText'?limpio(n.name?.value):hijos(n).map(texto).filter(Boolean).join(' ')||limpio(n.name?.value),raro=n=>hijos(n).some(h=>conFoco(h)||['table','cell','gridcell','row','LayoutTable','LayoutTableCell','LayoutTableRow'].includes(rol(h))||raro(h));
  const ver=n=>{const r=rol(n),h=hijos(n),nom=limpio(n.name?.value);
    if(CONTROL.includes(r)||r==='link'){const ex=val(n,'expanded'),pr=val(n,'pressed'),ck=val(n,'checked');out.push({r,t:`${nom||texto(n)||'(SIN NOMBRE)'}${n.value?.value&&n.value.value!==nom?` = ${n.value.value}`:''}, ${ROL[r]||r}${ex!==undefined?ex?', abierto':', cerrado':''}${pr==='true'?', activado':pr==='false'?', sin activar':''}${ck!==undefined?', '+ck:''}`});return}
    if(r==='image'||r==='img'||r==='Canvas'){if(nom)out.push({r,t:nom+', imagen'});return}
    const t=texto(n);if(r==='StaticText'||r==='LineBreak'){if(t)out.push({r,t});return}
    if(r!=='RootWebArea'){if((r==='heading'||conFoco(n))&&t&&!raro(n)){out.push({r,t:`${nom||t}${r==='heading'?', título '+val(n,'level'):''}`});return}
      if(h.length&&h.every(x=>rol(x)==='StaticText')&&t){out.push({r,t});return}}
    h.forEach(ver)};ver(nodes[0]);return out}
module.exports={leer};
