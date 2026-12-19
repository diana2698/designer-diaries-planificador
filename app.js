const ST=[["idea","Idea"],["guion","Guion listo"],["grabado","Grabado"],["editado","Editado"],["publicado","Publicado"]];
const F=["title","pub","time","plat","fmt","cat","obj","act","notes","insight","final","cover"];
const OBJ=["Alcance","Conexión","Educación","Crecimiento","Autoridad","Conversión"],ACT=["Compartir","Guardar","Comentar","Seguir","Visitar perfil","Hacer clic","Escribir mensaje"];
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const iso=(y,m,d)=>y+"-"+pad(m+1)+"-"+pad(d);
let posts={},ideas={},cats={},icol=null,ccol=null,view="cal",cur=new Date(),col=null,editing=null,ready=false,confirmDel=false;
const IC=[["corto","Reel 7 a 15 seg","Objetivo: repost","guion"],["mediano","Reel 30 a 45 seg","Objetivo: visualizaciones y comentarios","grabado"],["largo","Reel 60 seg","Objetivo: seguidores","editado"],["carrusel","Carrusel","Objetivo: guardados y comentarios","publicado"]];
cur.setDate(1);
const now=new Date(),tIso=iso(now.getFullYear(),now.getMonth(),now.getDate());
const fmtD=s=>s?new Date(s+"T12:00:00").toLocaleDateString("es",{day:"numeric",month:"short"}):"Sin fecha";
const safeUrl=u=>/^https?:\/\//i.test(u||"");

function note(t){const n=$("#note");n.textContent=t;n.style.display="block";clearTimeout(note.t);note.t=setTimeout(()=>n.style.display="none",4000)}
function warn(t){const w=$("#warn");w.textContent=t;w.hidden=!t}
function fail(e){warn("No se pudo guardar el cambio (código: "+((e&&e.code)||"desconocido")+"). Si ves este aviso, dime el código y lo corrijo.");note("No se pudo guardar")}
function persistLocal(){try{localStorage.setItem("dd-posts",JSON.stringify(posts));localStorage.setItem("dd-ideas",JSON.stringify(ideas));localStorage.setItem("dd-cats",JSON.stringify(cats))}catch(e){}}
async function save(p){posts[p.id]=p;render();
  if(col){try{await col.doc(p.id).set(p)}catch(e){fail(e)}}else persistLocal()}
async function del(id){delete posts[id];render();
  if(col){try{await col.doc(id).delete()}catch(e){fail(e)}}else persistLocal()}

const lnk=s=>esc(s).replace(/https?:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener">${u.length>34?u.slice(0,32)+"…":u}</a>`);
const merge=(s,old)=>{const nw={},t=Date.now();
  s.docs.forEach(d=>{const id=d.id;if(gone[id]&&t-gone[id]<20000)return;nw[id]=(pend[id]&&t-pend[id]<20000&&old[id])?old[id]:{...d.data()}});
  Object.keys(pend).forEach(id=>{if(!nw[id]&&old[id]&&t-pend[id]<20000)nw[id]=old[id]});return nw};
async function persistIdea(o){pend[o.id]=Date.now();
  if(icol){try{await icol.doc(o.id).set(o);warn("");note("Guardado")}catch(e){fail(e)}}else{persistLocal();note("Guardado")}}
const fbTitle=d=>{const w=d.split(/\s+/).filter(Boolean);return w.slice(0,5).join(" ")+(w.length>5?"…":"")};
async function autoTitle(id){
  try{
    const o=ideas[id];if(!o||!o.desc)return;
    const smp=DD.sample;
    const r=await smp("Eres un asistente que pone títulos a ideas de contenido para redes sociales. Lee la idea y responde SOLO con un título en español de 1 a 3 palabras que nombre su tema central, sin comillas, sin punto final y sin explicaciones.\nEjemplos:\n«A veces la persona más difícil de impresionar es la que me mira desde el espejo» → Perfeccionismo\n«Nadie te juzga como te juzgas a ti mismo» → Juzgarse\n«Estoy aprendiendo a sentirme orgullosa de mí cuando las cosas no salen exactamente como las imaginé» → Orgullo personal\n«La verdadera manera de medir el éxito es quedarse cuando aún no ves los resultados que quieres» → Éxito y resultados\n«Me gusta la gente que habla de sus sueños como si ya hubieran hecho las maletas» → Sueños\n\nIdea: «"+o.desc+"»\nTítulo:",{modelTier:"quick"});
    const t=(r.text||"").split("\n")[0].replace(/^[\s"«“'\-]+|[\s"»”'.]+$/g,"").slice(0,40);
    const cur=ideas[id];if(!t||!cur||cur.text!==fbTitle(cur.desc))return;
    cur.text=t;render();await persistIdea(cur);
  }catch(e){}
}
async function addIdea(c){const i=$('[data-in="'+c+'"]'),dd=$('[data-in="'+c+'-d"]'),desc=dd.value.trim();let t=i.value.trim();
  if(!t&&!desc){i.focus();return}
  const auto=!t;if(auto)t=fbTitle(desc);
  const cs=$('[data-in="'+c+'-c"]');let cat=cs?cs.value:"";
  if(cat==="__new"){const ni=$('[data-in="'+c+'-n"]');cat=ni?ni.value.trim():"";
    if(!cat){if(ni)ni.focus();return}
    if(!catNames(c).includes(cat)){const co={id:"c"+Date.now().toString(36),col:c,name:cat,ts:Date.now()};cats[co.id]=co;pend[co.id]=Date.now();if(ccol){ccol.doc(co.id).set(co).catch(fail)}else persistLocal()}}
  const o={id:"i"+Date.now().toString(36),col:c,text:t,desc,cat,done:false,ts:Date.now()};ideas[o.id]=o;
  ao.delete(c);nco.delete(c);if(cat)cx.add(c+"|"+cat);render();
  await persistIdea(o);if(auto)autoTitle(o.id)}
async function setIdea(id,done){const o=ideas[id];if(!o)return;o.done=done;render();await persistIdea(o)}
async function delIdea(id){delete ideas[id];gone[id]=Date.now();render();
  if(icol){try{await icol.doc(id).delete()}catch(e){fail(e)}}else persistLocal()}
let eIdea=null;const exp=new Set(),cx=new Set(),ao=new Set(),nco=new Set(),inf=new Set();const pend={},gone={};let rcCol="",rcOld="";
function fillCat(sel){const k=$("#i-col").value,names=catNames(k);
  $("#i-cat").innerHTML='<option value="">Sin categoría</option>'+names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join("")+'<option value="__new">+ Añadir categoría…</option>';
  $("#i-cat").value=names.includes(sel)?sel:"";$("#i-catn").hidden=true;$("#i-catn").value=""}
function openI(id){const o=ideas[id];if(!o)return;eIdea=id;$("#i-text").value=o.text||"";$("#i-desc").value=o.desc||"";$("#i-col").value=o.col;fillCat(o.cat||"");$("#idlg").showModal()}
async function saveI(){const o=ideas[eIdea];if(!o)return;let t=$("#i-text").value.trim();const d=$("#i-desc").value.trim();
  if(!t&&!d){$("#i-text").focus();return}
  const nc=$("#i-col").value;let cat=$("#i-cat").value;
  if(cat==="__new"){cat=$("#i-catn").value.trim();if(!cat){$("#i-catn").focus();return}
    if(!catNames(nc).includes(cat)){const co={id:"c"+Date.now().toString(36),col:nc,name:cat,ts:Date.now()};cats[co.id]=co;pend[co.id]=Date.now();if(ccol){ccol.doc(co.id).set(co).catch(fail)}else persistLocal()}}
  const auto=!t;if(auto)t=fbTitle(d);const dchg=d!==(o.desc||"");
  o.text=t;o.desc=d;o.col=nc;o.cat=cat;
  if(o.cat)cx.add(o.col+"|"+o.cat);if(dchg&&d)exp.add(o.id);
  $("#idlg").close();render();
  await persistIdea(o);if(auto)autoTitle(o.id)}
async function saveRC(){const nn=$("#c-name").value.trim();$("#cdlg").close();if(!nn||nn===rcOld)return;
  if(catNames(rcCol).includes(nn)){note("Ya existe una categoría con ese nombre.");return}
  const tasks=[];
  Object.values(cats).filter(c=>c.col===rcCol&&c.name===rcOld).forEach(c=>{c.name=nn;pend[c.id]=Date.now();tasks.push(()=>ccol?ccol.doc(c.id).set(c):persistLocal())});
  Object.values(ideas).filter(o=>o.col===rcCol&&o.cat===rcOld).forEach(o=>{o.cat=nn;tasks.push(()=>persistIdea(o))});
  if(cx.has(rcCol+"|"+rcOld)){cx.delete(rcCol+"|"+rcOld);cx.add(rcCol+"|"+nn)}
  render();
  try{for(const t of tasks)await t();warn("");note("Guardado")}catch(e){fail(e)}}
async function delCat(){const k=rcCol,n=rcOld;$("#kdlg").close();const tasks=[];
  Object.values(cats).filter(c=>c.col===k&&c.name===n).forEach(c=>{delete cats[c.id];gone[c.id]=Date.now();tasks.push(()=>ccol?ccol.doc(c.id).delete():persistLocal())});
  Object.values(ideas).filter(o=>o.col===k&&o.cat===n).forEach(o=>{o.cat="";tasks.push(()=>persistIdea(o))});
  cx.delete(k+"|"+n);render();
  try{for(const t of tasks)await t();warn("");note("Categoría eliminada")}catch(e){fail(e)}}
const FLASK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 3h5M10.5 3v6.2L5 19.2a1.7 1.7 0 0 0 1.5 2.5h11a1.7 1.7 0 0 0 1.5-2.5l-5.5-10V3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.6 15.5h8.8l2.1 3.9a.8.8 0 0 1-.7 1.2H6.2a.8.8 0 0 1-.7-1.2z" fill="currentColor" opacity=".4"/></svg>';
const PENCIL='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L8 19l-4 1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M14.5 6.5l3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M5 16l3 3-4 1z" fill="currentColor" opacity=".4"/></svg>';
const catDoc=(k,n)=>Object.values(cats).find(c=>c.col===k&&c.name===n);
function infPanel(k,n,key){const f=(catDoc(k,n)||{}).info||{};
  const sec=(t,v)=>`<div><h3>${t}</h3>${v?`<p>${lnk(v)}</p>`:'<p class="em">Sin definir todavía</p>'}</div>`;
  return `<div class="infp">${sec("Fórmula",f.formula)}${sec("Visualidad",f.visual)}${sec("Ejemplos",f.examples)}</div>`}
let infKey="";
function openInf(key){const i=key.indexOf("|"),k=key.slice(0,i),n=key.slice(i+1);infKey=key;const f=(catDoc(k,n)||{}).info||{};
  $("#inf-t").textContent=n;$("#inf-f").value=f.formula||"";$("#inf-v").value=f.visual||"";$("#inf-e").value=f.examples||"";$("#infdlg").showModal()}
async function saveInf(){const i=infKey.indexOf("|"),k=infKey.slice(0,i),n=infKey.slice(i+1);let c=catDoc(k,n);
  if(!c){c={id:"c"+Date.now().toString(36),col:k,name:n,ts:Date.now()};cats[c.id]=c}
  c.info={formula:$("#inf-f").value.trim(),visual:$("#inf-v").value.trim(),examples:$("#inf-e").value.trim()};
  pend[c.id]=Date.now();$("#infdlg").close();inf.add(infKey);render();
  if(ccol){try{await ccol.doc(c.id).set(c);warn("");note("Guardado")}catch(e){fail(e)}}else{persistLocal();note("Guardado")}}
async function addCat(k){const i=$('[data-in="'+k+'-n"]'),n=i.value.trim();if(!n){i.focus();return}
  if(catNames(k).includes(n)){note("Esa categoría ya existe.");return}
  i.value="";const o={id:"c"+Date.now().toString(36),col:k,name:n,ts:Date.now()};cats[o.id]=o;cx.add(k+"|"+n);render();
  if(ccol){try{await ccol.doc(o.id).set(o)}catch(e){fail(e)}}else persistLocal()}
const catNames=k=>[...new Set([...Object.values(cats).filter(c=>c.col===k).sort((a,b)=>a.ts-b.ts).map(c=>c.name),...Object.values(ideas).filter(o=>o.col===k&&o.cat).map(o=>o.cat)])];
const srt=a=>a.sort((x,y)=>(x.done-y.done)||(y.ts-x.ts));
const rowH=o=>{const ex=exp.has(o.id);return `<div class="idea${o.done?" done":""}"><span class="ia"><button class="x" data-ie="${esc(o.id)}" aria-label="Editar idea">✎</button></span><input type="checkbox" data-chk="${esc(o.id)}"${o.done?" checked":""} aria-label="Marcar como hecha">${o.desc?`<button class="cv" data-ex="${esc(o.id)}" aria-expanded="${ex}" aria-label="${ex?"Ocultar":"Ver"} descripción">${ex?"▾":"▸"}</button>`:""}<span class="tt">${lnk(o.text)}</span>${o.desc&&ex?`<span class="ds">${lnk(o.desc)}</span>`:""}</div>`};
const formH=(k,l,names)=>`<div class="addn"><input data-in="${k}" placeholder="Título (opcional: si lo dejas vacío, lo creo yo)" aria-label="Título de la idea en ${l}"><textarea data-in="${k}-d" rows="2" placeholder="Descripción: gancho, link, detalles (opcional)" aria-label="Descripción"></textarea><select data-in="${k}-c" data-sel="${k}" aria-label="Categoría"><option value="">Sin categoría</option>${names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join("")}<option value="__new">+ Añadir categoría…</option></select>${nco.has(k)?`<input data-in="${k}-n" placeholder="Nombre de la categoría" aria-label="Nombre de la categoría">`:""}<div class="acts"><button class="btn" data-close="${k}">Cancelar</button><button class="btn pri" data-ia="${k}">Añadir</button></div></div>`;
function ideasView(){return `<div class="scroll"><div class="ideas">`+IC.map(([k,l,s,v])=>{
  const its=Object.values(ideas).filter(o=>o.col===k),pend=its.filter(o=>!o.done).length,names=catNames(k),op=ao.has(k);
  const grps=names.map(n=>{const g=srt(its.filter(o=>o.cat===n)),key=k+"|"+n,open=cx.has(key),io=open&&inf.has(key);
    return `<div class="grp"><div class="gh2"><button class="gh" data-cx="${esc(key)}" aria-expanded="${open}"><span><b>${esc(n)}</b></span><span class="gc">${open?"":g.filter(o=>!o.done).length}</span></button>${open?`<button class="x" data-rc="${esc(key)}" aria-label="Renombrar o eliminar categoría">✎</button>`:""}</div>${open?`<div class="gh2"><button class="gh sub" data-inf="${esc(key)}" aria-expanded="${io}"><span>${io?"▾":"▸"} <b>Fórmula</b></span></button><button class="x" data-infe="${esc(key)}" aria-label="Editar fórmula">✎</button></div>${io?infPanel(k,n,key):""}`:""}${open?(g.map(rowH).join("")||'<span class="none">Sin ideas todavía</span>'):""}</div>`}).join("");
  const free=srt(its.filter(o=>!o.cat)).map(rowH).join("");
  return `<section class="colm" style="--s:${ICOL[k]}"><h2><span class="hic">${k==="carrusel"?ICP:ICV}${l}<span class="cnt">${pend}</span></span><button class="plus" data-open="${k}" aria-expanded="${op}" aria-label="${op?"Cerrar formulario":"Añadir idea en "+l}">${op?"×":"+"}</button></h2>${s?`<span class="meta">${s}</span>`:""}${op?formH(k,l,names):""}`+grps+(free||(grps?"":'<span class="none">Sin ideas todavía</span>'))+"</section>"}).join("")+"</div></div>"}
const ICV='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.5l6-3.5v10l-6-3.5z"/></svg>';
const ICG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/><circle cx="12" cy="12" r="3.3"/></svg>';
const ICP='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5-5 4 4 3-3 4 4"/></svg>';
const PAL=[["v1","#EDE4FF","#2a1457","Idea"],["v2","#D8C7FF","#2a1457","Guion listo"],["v3","#B79BFF","#1d0a45","Grabado"],["v4","#8A5CF0","#fff","Editado"],["v5","#5B2FC9","#fff","Publicado"]];
const PALX=[["lima","#E4F36A","#2b3300","Preparar"],["rosa","#FFC2DC","#5a0c33","Grabar"],["durazno","#FFB98A","#4a2000","Editar"],["cielo","#BFE3FF","#0b2e4a","Análisis"]];
const ICOL={corto:"#BFD42F",mediano:"#F28DB8",largo:"#7C4DEB",carrusel:"#4FA8E8"};
const ST2C={idea:"v1",guion:"v2",grabado:"v3",editado:"v4",publicado:"v5"};
const pcol=p=>p.kind==="prod"?(PALX.find(c=>c[0]===p.color)||PALX[0]):(PAL.find(c=>c[0]===p.color)||PAL.find(c=>c[0]===ST2C[p.status])||PAL[0]);
const fk=f=>/Carrusel/i.test(f||"")?"carrusel":/60/.test(f||"")?"largo":/30/.test(f||"")?"mediano":/7 a 15/.test(f||"")?"corto":"otro";
const mq=matchMedia("(max-width:700px)"),mob=()=>mq.matches;
try{mq.addEventListener("change",()=>render())}catch(e){}
function agenda(){const y=cur.getFullYear(),m=cur.getMonth(),n=new Date(y,m+1,0).getDate(),by={};
  Object.values(posts).forEach(p=>{if(p.pub)(by[p.pub]=by[p.pub]||[]).push(p)});
  let h="";for(let d=1;d<=n;d++){const k=iso(y,m,d),L=by[k]||[];if(!L.length&&k!==tIso)continue;
    h+=`<div class="ag"${k===tIso?' aria-current="date"':""}><div class="agd"><b>${d}</b><span>${new Date(y,m,d,12).toLocaleDateString("es",{weekday:"short"})}</span></div><div class="agl">${L.map(p=>{const c=pcol(p);return `<button class="chip" style="--bg:${c[1]};--fg:${c[2]}" data-chip="${esc(p.id)}">${p.kind==="prod"?ICG:fk(p.fmt)==="carrusel"?ICP:ICV}<span>${esc(p.title)}</span></button>`}).join("")||'<span class="none">Hoy no hay nada programado</span>'}</div><button class="add" data-add="${k}" aria-label="Añadir pieza el día ${d}">+</button></div>`}
  return `<div class="agenda">${h||'<p class="empty">No hay piezas este mes.</p>'}</div><div class="legend">${PAL.concat(PALX).map(c=>`<span><i style="background:${c[1]}"></i>${c[3]}</span>`).join("")}</div>`}
function cal(){
  const y=cur.getFullYear(),m=cur.getMonth(),lead=(new Date(y,m,1).getDay()+6)%7,n=new Date(y,m+1,0).getDate(),by={};
  Object.values(posts).forEach(p=>{if(p.pub)(by[p.pub]=by[p.pub]||[]).push(["pub",p])});
  let h=["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"].map(x=>`<div class="dh">${x}</div>`).join("");
  for(let i=0;i<lead;i++)h+='<div class="day off"></div>';
  for(let d=1;d<=n;d++){const k=iso(y,m,d);
    h+=`<div class="day"${k===tIso?' aria-current="date"':""}><span class="num">${d}</span><button class="add" data-add="${k}" aria-label="Añadir pieza el día ${d}">+</button>`
    +(by[k]||[]).map(([t,p])=>{const c=pcol(p);return `<button class="chip" style="--bg:${c[1]};--fg:${c[2]}" data-chip="${esc(p.id)}" title="${esc(p.fmt)}">${p.kind==="prod"?ICG:fk(p.fmt)==="carrusel"?ICP:ICV}<span>${esc(p.title)}</span></button>`}).join("")+"</div>";}
  return `<div class="scroll"><div class="grid">${h}</div></div><div class="legend">${PAL.concat(PALX).map(c=>`<span><i style="background:${c[1]}"></i>${c[3]}</span>`).join("")}</div>`;
}
const GR=[["Alcance",[["views","Visualizaciones"],["reach","Cuentas alcanzadas"]]],["Retención",[["watch","Tiempo medio de reproducción (s)"],["ret","Retención (%)"],["drop","Abandono inicial (%)"]]],["Conexión",[["shares","Compartidos"],["reposts","Reposts"],["comments","Comentarios"]]],["Educación",[["saved","Guardados"],["shares","Compartidos"]]],["Crecimiento",[["follows","Seguidores obtenidos"]]],["Autoridad",[["visits","Visitas al perfil"],["inter","Interacciones"]]],["Conversión",[["clicks","Clics"],["msgs","Mensajes"],["leads","Clientes potenciales"]]]];
const SNAP=[["w1","Semanal"],["d15","Quincenal"]];
const nf=n=>typeof n==="number"?n.toLocaleString("es"):esc(n);
const objOf=p=>p.obj||"";
const dayL=s=>s?new Date(s+"T12:00:00").toLocaleDateString("es",{weekday:"short",day:"numeric",month:"short"}):"Sin fecha";
const fmtIc=p=>fk(p.fmt)==="carrusel"?ICP:ICV;
const lastSnap=p=>{const s=p.stats||{};return s.d15||s.m1||s.w1||null};
const mk=d=>d.getFullYear()+"-"+pad(d.getMonth()+1);
const snip=(t,n)=>{t=(t||"").replace(/\s+/g," ").trim();return t.length>n?t.slice(0,n)+"…":t};
function statSum(p){const s=p.stats||{},parts=[];
  SNAP.forEach(([k,l])=>{const d=s[k];if(!d)return;const bits=[["views","vis."],["watch","s medios"],["shares","compart."],["saved","guard."],["comments","coment."],["follows","seg."]].filter(x=>typeof d[x[0]]==="number").map(x=>nf(d[x[0]])+" "+x[1]);if(bits.length)parts.push(`<b>${l}:</b> ${bits.join(" · ")}`)});
  return parts.length?parts.join("<br>"):'<span class="none">Pendiente</span>'}
const imgsOf=p=>(Array.isArray(p.imgs)?p.imgs:[]).filter(x=>/^[a-f0-9]{16,64}$/.test(String(x))).map(x=>DD.imgUrl(x)).filter(Boolean);
function filesCell(p){const id=esc(p.id),ls=[];
  if(safeUrl(p.final))ls.push(`<a href="${esc(p.final)}" target="_blank" rel="noopener">${fk(p.fmt)==="carrusel"?"Carrusel":"Video"} ↗</a>`);
  if(safeUrl(p.cover))ls.push(`<a href="${esc(p.cover)}" target="_blank" rel="noopener">Portada ↗</a>`);
  const im=imgsOf(p);if(im.length)ls.push(`<span class="meta">${im.length} láminas</span><span class="thumbs">${im.map(u=>`<img src="${u}" alt="" loading="lazy">`).join("")}</span>`);
  return `<div class="tc" data-l="Archivos finales">${ls.join("")||'<span class="none">Sin archivos</span>'}<button class="fe" data-rd="${id}|files">${ls.length?"Editar enlaces":"Añadir enlaces"}</button></div>`}
function trow(p){const c=ICOL[fk(p.fmt)]||"#999",id=esc(p.id),ob=objOf(p);
  return `<div class="trow"><button class="tc" data-l="Post" data-rd="${id}|idea"><span class="tdate">${dayL(p.pub)}</span><b class="ttl" style="--c:${c}">${fmtIc(p)}<span>${esc(p.title)}</span></b><span class="meta">${esc(p.fmt)}</span><span class="meta">Objetivo: ${ob?esc(ob):"sin definir"}<br>Acción esperada: ${p.act?esc(p.act):"sin definir"}</span></button>`
  +`<button class="tc" data-l="Guion" data-rd="${id}|script">${p.script?`<span class="sn">${esc(snip(p.script,260))}</span>`:(getDraft(p)?`<span class="sn dim"><b>Idea:</b> ${esc(snip(getDraft(p),200))}</span>`:'<span class="none">Falta guion</span>')}</button>`
  +`<button class="tc" data-l="Caption" data-rd="${id}|cap">${p.cap?`<span class="sn">${esc(snip(p.cap,200))}</span>`:'<span class="none">Falta caption</span>'}</button>`
  +filesCell(p)
  +`<button class="tc" data-l="Resultados" data-rd="${id}|stats">${statSum(p)}</button></div>`}
function mAvg(key){const L=Object.values(posts).filter(p=>p.kind!=="prod"&&(p.pub||"").startsWith(key)&&lastSnap(p)),r={n:L.length};
  ["views","watch","shares","comments","saved"].forEach(m=>{const v=L.map(p=>lastSnap(p)[m]).filter(x=>typeof x==="number");r[m]=v.length?v.reduce((a,b)=>a+b,0)/v.length:null});
  const f=L.map(p=>lastSnap(p).follows).filter(x=>typeof x==="number");r.follows=f.length?f.reduce((a,b)=>a+b,0):null;return r}
function summary(){const y=cur.getFullYear(),m=cur.getMonth(),ks=[0,1,2].map(i=>{const d=new Date(y,m-i,1);return [mk(d),d.toLocaleDateString("es",{month:"short",year:"2-digit"})]}),A=ks.map(k=>mAvg(k[0]));
  const rows=[["views","Visualizaciones (prom. por pieza)"],["watch","Tiempo medio de reproducción, s (prom.)"],["shares","Compartidos (prom.)"],["comments","Comentarios (prom.)"],["saved","Guardados (prom.)"],["follows","Seguidores obtenidos (total)"]];
  const dl=(a,b)=>a==null||b==null||b===0?"":`<span class="dl ${a>=b?"up":"dn"}">${a>=b?"▲":"▼"} ${Math.abs(Math.round((a-b)/b*100))}%</span>`;
  const cell=v=>v==null?"—":nf(Math.round(v*10)/10);
  return `<section class="sumc"><h2>Comparativo mensual</h2><p class="meta">Con el último dato de cada pieza (quincenal, o semanal si aún no hay). La flecha compara con el mes anterior.</p><div class="scroll"><table class="st"><thead><tr><th></th>${ks.map(k=>`<th>${k[1]}</th>`).join("")}</tr></thead><tbody><tr><th>Piezas con datos</th>${A.map(a=>`<td>${a.n}</td>`).join("")}</tr>`
  +rows.map(([k,l])=>`<tr><th>${l}</th><td>${cell(A[0][k])} ${dl(A[0][k],A[1][k])}</td><td>${cell(A[1][k])} ${dl(A[1][k],A[2][k])}</td><td>${cell(A[2][k])}</td></tr>`).join("")+`</tbody></table></div></section>`}
function board(){const key=mk(cur),all=Object.values(posts).filter(p=>p.kind!=="prod");
  const L=all.filter(p=>(p.pub||"").startsWith(key)).sort((a,b)=>a.pub.localeCompare(b.pub)||String(a.title).localeCompare(String(b.title))),nd=all.filter(p=>!p.pub);
  return `<div class="tb"><div class="thead"><span>Post</span><span>Guion</span><span>Caption</span><span>Archivos finales</span><span>Resultados</span></div>${L.map(trow).join("")||'<p class="empty">No hay piezas en este mes.</p>'}${nd.length?'<h3 class="tsub">Sin fecha</h3>'+nd.map(trow).join(""):""}</div>`+summary()}
const IZM='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/></svg>',IZP='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6M10.5 7.5v6"/></svg>',ICED='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L8 19l-4 1z"/></svg>',ICCH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/></svg>',ICOK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
let reopenId=null;const insBusy=new Set(),insTried=new Set();let rd={id:null,tab:"script",edit:false,chat:false,turns:[],busy:false,ctl:null},rsz=1.25;
try{rsz=parseFloat(localStorage.getItem("dd-rsz"))||1.25}catch(e){}
const fmtS=t=>esc(t).split("\n").map(l=>/^\d+\.\s+[A-ZÁÉÍÓÚÑ]{3,}/.test(l)||/^(GUION|Ganchos alternativos|Grabación)/.test(l)?`<span class="sh">${l}</span>`:l).join("\n");
let smp=DD.sample;
const norm=t=>String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
function findIdea(p){if(p.ideaId&&ideas[p.ideaId])return ideas[p.ideaId];const t=norm(p.title);if(t.length<4)return null;const L=Object.values(ideas);
  return L.find(o=>norm(o.text)===t)||L.find(o=>{const n=norm(o.text);return n.length>5&&t.length>5&&(n.includes(t)||t.includes(n))})||null}
function getDraft(p){const o=findIdea(p);if(o&&o.desc)return o.desc;const m=(p.notes||"").match(/Idea:\s*([\s\S]*)/);return m?m[1].trim():""}
function rules(p){const o=findIdea(p),ex=Object.values(ideas).find(x=>/^GUION/.test(x.desc||"")&&(!o||x.id!==o.id)),f=fk(p.fmt),dr=getDraft(p);
  const est=f==="largo"?"Reel 60 seg. Estructura numerada: 1. GANCHO, 2. CONTEXTO, 3. DESARROLLO, 4. GIRO O DESENLACE, 5. CONEXIÓN, 6. MENSAJE CLAVE Y CTA. Al final «Ganchos alternativos:» con 2 opciones. No pongas notas de grabación."
   :f==="mediano"?"Reel 30 a 45 seg. Estructura numerada: 1. GANCHO, 2. DESARROLLO, 3. MENSAJE CLAVE Y CTA (invita a comentar). Al final «Ganchos alternativos:» con 2 opciones."
   :f==="corto"?"Reel 7 a 15 seg. Una sola idea potente, hecha para reenviar (repost). Estructura numerada: 1. GANCHO, 2. FRASE CLAVE."
   :"Carrusel. Estructura: DIAPOSITIVA 1 (portada con gancho), DIAPOSITIVAS 2 a 7 (una idea por diapositiva, texto corto), DIAPOSITIVA FINAL con CTA para guardar y comentar.";
  return `Eres la guionista de «Designer Diaries», una cuenta de Instagram sobre branding y diseño contado a través de historias de marcas. Hablas con su creadora para escribir el guion de UNA pieza, en español, en primera persona (voz femenina), cercano, con frases cortas pensadas para decirse en voz alta.

PIEZA
Título: ${p.title}
Fecha de publicación: ${p.pub||"sin fecha"}
Plataforma: ${p.plat||"Instagram"}
Formato y duración: ${p.fmt}
Categoría: ${p.cat||"sin definir"}
Objetivo de la pieza: ${objOf(p)||"sin definir"}
Acción esperada del público: ${p.act||"sin definir"}
Notas de la pieza: ${p.notes||"(sin notas)"}
Idea de partida (notas de la creadora): ${dr||"(todavía no hay descripción)"}
${p.script?"Guion actual, que la creadora quiere ajustar:\n"+p.script:""}

FORMATO DEL GUION
${est}
No pongas línea de título (el título, formato y CTA ya están en la pieza): empieza directamente con el guion. Escribe el guion completo, palabra por palabra, tal como ella lo dirá a cámara.

${ruleList().length?"REGLAS FIJAS DE LA CREADORA (valen para todos los guiones; síguelas siempre, tienen prioridad sobre tus costumbres):\n"+ruleList().map((r,i)=>(i+1)+". "+r.text).join("\n")+"\n\n":""}CÓMO TRABAJAR
- Todo el guion debe servir al objetivo y a la acción esperada de arriba: el gancho, el ritmo y sobre todo el cierre (CTA) tienen que empujar exactamente esa acción (compartir, guardar, comentar, seguir, etc.) y respetar la duración del formato.
- Si la idea todavía no tiene una lección de branding clara, propón primero 3 aprendizajes posibles (una línea cada uno) y pregunta cuál prefiere. Si ya está clara, escribe el borrador directamente.
- No inventes datos. Si una fecha, cifra o hecho no es seguro, márcalo con [verificar] para que la creadora lo confirme.
- Cada vez que entregues una versión COMPLETA del guion, ponla entre una línea ===GUION=== y una línea ===FIN===. Fuera de esas líneas escribe solo comentarios breves (una o dos frases). No pongas nada más dentro de las marcas que el guion.
- Cuando la creadora pida cambios, entrega el guion completo de nuevo entre las marcas.
${ex?"\nEJEMPLO DE SU ESTILO (otro tema; no copies el contenido):\n"+String(ex.desc).slice(0,3800):""}`}
const flatScript=t=>{const H=/^\s*\d+\.\s+(GANCHO|CONTEXTO|DESARROLLO|GIRO|CONEXI[ÓO]N|MENSAJE|FRASE|CTA|CIERRE|DESENLACE)\b/i,out=[];let skip=false;
  for(const l of t.split("\n")){if(/^\s*(GUION\b|Guion\b)/.test(l)&&!out.length)continue;
    if(/^\s*Grabaci[óo]n\s*:/i.test(l)){skip=true;continue}
    if(skip){if(!l.trim())skip=false;continue}
    if(H.test(l)&&l.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g,"").length<60&&l===l.toUpperCase()||/^\s*\d+\.\s+[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ,Y\/O()\d:.\-–—]*$/.test(l)||/^\s*\d+\.\s+(GANCHO|CONTEXTO|DESARROLLO|GIRO|CONEXI[ÓO]N|MENSAJE CLAVE|FRASE CLAVE)\b.{0,60}$/.test(l)&&/^\s*\d+\.\s+[A-ZÁÉÍÓÚÑ ,Y]{4,}/.test(l))continue;
    out.push(l)}
  return out.join("\n").replace(/\n{3,}/g,"\n\n").trim()};
const MK=/===GUION===\s*([\s\S]*?)\s*(?:===FIN===|$)/;
const lastBlock=ts=>{for(let i=ts.length-1;i>=0;i--){if(ts[i].role==="assistant"){const m=ts[i].content.match(MK);if(m&&m[1].trim())return m[1].trim()}}return ""};
const bub=t=>{if(t.role==="user")return `<div class="bu me">${esc(t.content)}</div>`;const c=t.content,m=c.match(MK);
  if(!m)return `<div class="bu ai">${esc(c)||"…"}</div>`;
  return `<div class="bu ai">${esc(c.slice(0,m.index).trim())}<div class="gblk">${fmtS(m[1].trim())}</div>${esc(c.slice(m.index+m[0].length).trim())}</div>`};
const errCopy=c=>({rate_limited:"Demasiadas consultas seguidas. Espera un momento y prueba de nuevo.",session_expired:"Tu sesión expiró: vuelve a entrar.",no_key:"Falta guardar la clave de Claude en Supabase.",network:"Sin conexión. Revisa tu internet e intenta de nuevo."})[c]||"No pude responder ahora. Intenta de nuevo.";
function paintLog(){const el=$("#chatlog");if(!el)return;el.innerHTML=(rd.turns||[]).map(bub).join("");el.scrollTop=el.scrollHeight}
const chatShown=p=>rd.tab==="script"&&(!p.script||rd.chat);
function chatView(p){const dr=getDraft(p),t=rd.turns||[],blk=lastBlock(t);
  return `<div>${dr&&!p.script?`<details class="dr" open><summary>Idea de partida</summary><div class="rtx" style="font-size:.95rem;margin-top:6px">${lnk(dr)}</div></details>`:""}<details class="dr"><summary>Reglas fijas (${ruleList().length})</summary><div style="margin-top:6px">${ruleList().map(r=>`<div class="rtx" style="font-size:.9rem;display:flex;gap:8px;align-items:flex-start;margin-bottom:6px"><span style="flex:1">${esc(r.text)}</span><button class="btn" data-rdel="${esc(r.id)}" aria-label="Borrar regla">✕</button></div>`).join("")||'<p class="meta">Todavía no hay. Escribe una instrucción que quieras que recuerde siempre y pulsa «📌 Fijar regla».</p>'}</div></details><div id="chatlog" class="clog">${t.map(bub).join("")||'<p class="meta">Escríbeme o dicta con el micrófono lo que quieras. Si pulsas Enviar sin escribir nada, te propongo el primer borrador con los datos de la pieza. Cuando el guion te guste, pulsa «Terminado» arriba.</p>'}</div>`
  +(!smp?'<p class="none">El chat no está disponible ahora.</p>':`<div class="cin"><textarea id="r-msg" rows="2" placeholder="Escribe aquí… (Ctrl+Enter para enviar)"></textarea><div class="acts" style="margin-top:6px"><button class="btn" data-rpin="" title="Guarda lo escrito como regla para todos los guiones, sin enviarlo">📌 Fijar regla</button>${dic?`<button class="btn" data-cmic="" aria-label="Dictar con el micrófono">${rec?"■ Parar dictado":"🎤 Dictar"}</button>`:""}${rd.busy?'<button class="btn" data-cstop="">Detener</button>':'<button class="btn pri" data-csend="">Enviar</button>'}</div></div>`)+`</div>`}
let rls={},rcol=null;
function ruleList(){return Object.values(rls).sort((a,b)=>(a.ts||0)-(b.ts||0))}
function addRule(t){t=t.trim();if(!t)return;const o={id:"r"+Date.now().toString(36),text:t,ts:Date.now()};rls[o.id]=o;pend[o.id]=Date.now();
  if(rcol)rcol.doc(o.id).set(o).catch(()=>note("No pude guardar la regla"));else{try{localStorage.setItem("dd-rules",JSON.stringify(rls))}catch(e){}}note("Regla fijada");reader()}
function delRule(id){delete rls[id];gone[id]=Date.now();
  if(rcol)rcol.doc(id).delete().catch(()=>note("No pude borrar la regla"));else{try{localStorage.setItem("dd-rules",JSON.stringify(rls))}catch(e){}}reader()}
let rec=false,dic=null,dbase="",dfin="";
function micUI(){const b=$("[data-cmic]");if(b)b.textContent=rec?"■ Parar dictado":"🎤 Dictar"}
function micToggle(){if(!dic){note("El dictado solo funciona en Chrome o en la app de escritorio de Claude (ventana principal).");return}
  if(dic.active()){dic.stop().catch(()=>{});return}
  const e=$("#r-msg");dbase=e?e.value:"";dfin="";
  dic.start({language:"es"}).catch(x=>{if(x&&x.code==="not_granted")note("Dictado sin permiso. Puedes activarlo en el menú de Permisos del artefacto.");else if(x&&x.code==="unavailable")note("El dictado no está disponible en esta vista.");else if(x&&x.code!=="stopped"&&x.code!=="dismissed")note("No pude iniciar el dictado.")})}
async function csend(txt){const id=rd.id,p=posts[id];if(!p||!smp||rd.busy||!txt)return;
  rd.turns=(rd.turns||[]).concat([{role:"user",content:txt},{role:"assistant",content:""}]);rd.busy=true;rd.ctl=new AbortController();reader();paintLog();
  let hist=rd.turns.slice(0,-1).slice(-24);while(hist.length&&hist[0].role!=="user")hist.shift();
  const last=()=>rd.turns[rd.turns.length-1];
  try{const r=await smp([{role:"user",content:rules(p)}].concat(hist),{cache:false,signal:rd.ctl.signal,modelTier:"default",onText:({text})=>{if(rd.id===id){last().content=text;paintLog()}}});last().content=r.text}
  catch(e){if(e&&e.text)last().content=e.text;else rd.turns.pop();if(!e||e.code!=="cancelled")note(errCopy(e&&e.code))}
  rd.busy=false;rd.ctl=null;
  const q=posts[id];if(q)save({...q,chat:rd.turns.filter(t=>t.content).slice(-30)});
  if(rd.id===id)reader()}
async function genInsight(id){const p=posts[id];if(!p||!smp||insBusy.has(id))return;const src=p.script||getDraft(p);if(!src)return;insBusy.add(id);
  try{const r=await smp(`Eres la estratega de «Designer Diaries» (branding y diseño contado con historias de marcas). Escribe el INSIGHT de esta pieza: el aprendizaje de branding que deja, en 1 o 2 frases, en español, directo, sin comillas ni título, conectado con el objetivo y la acción esperada. No inventes datos.\n\nPieza: ${p.title}\nFormato: ${p.fmt}\nObjetivo: ${objOf(p)||"sin definir"}\nAcción esperada: ${p.act||"sin definir"}\n\n${p.script?"Guion":"Idea"}:\n${String(src).slice(0,4000)}`,{cache:false,modelTier:"quick"});
    const t=r.text.trim().replace(/^insight\s*:\s*/i,"");const q=posts[id];if(q&&t)save({...q,insight:t})}
  catch(e){}insBusy.delete(id);if(rd.id===id)reader()}
function reader(){const p=posts[rd.id],d=$("#rdlg");if(!p){if(d.open)d.close();return}
  const tabs=[["idea","Post"],["script","Guion"],["cap","Caption"],["files","Archivos"],["stats","Resultados"]],txt=rd.tab==="script"||rd.tab==="cap";let b="";
  if(chatShown(p))b=chatView(p);
  else if(txt){const t=p[rd.tab]||"";
    const ed=rd.edit||(rd.tab==="cap"&&!t);
    b=ed?`<textarea id="r-ed" class="red" style="${rd.tab==='cap'?'min-height:0;height:200px':''}" placeholder="${rd.tab==="cap"?"Escribe o pega aquí el caption":""}">${esc(t)}</textarea><div class="acts">${t?'<button class="btn" data-rcancel="">Cancelar</button>':""}<button class="btn pri" data-rsave="">Guardar</button></div>`
    :`<div class="rtx" style="font-size:${rsz}rem">${t?(rd.tab==="script"?fmtS(flatScript(t)):esc(t)):`<span class="none">Todavía no hay guion. Lo escribimos en el chat y aparece aquí.</span>`}</div>`}
  else if(rd.tab==="files"){const im=imgsOf(p);
    b=(im.length?`<h3>Láminas (${im.length})</h3><div class="gal">${im.map((u,i)=>`<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="Lámina ${i+1}" loading="lazy"><span>${i+1}/${im.length}</span></a>`).join("")}</div>`:"")+`<label>Post final<input id="r-final" type="url" placeholder="https://" value="${esc(p.final||"")}"></label><label>Portada<input id="r-cover" type="url" placeholder="https://" value="${esc(p.cover||"")}"></label><label>Otros archivos<textarea id="r-files" rows="4" placeholder="https://">${esc(p.files||"")}</textarea></label><div class="acts"><button class="btn pri" data-rfsave="">Guardar enlaces</button></div>`
    +((safeUrl(p.final)||safeUrl(p.cover))?`<p class="meta">Abrir: ${safeUrl(p.final)?`<a href="${esc(p.final)}" target="_blank" rel="noopener">pieza final</a> `:""}${safeUrl(p.cover)?`<a href="${esc(p.cover)}" target="_blank" rel="noopener">portada</a>`:""}</p>`:"")}
  else if(rd.tab==="stats"){const s=p.stats||{};
    b=SNAP.map(([k,l])=>{const x=s[k];if(!x)return `<h3>${l}</h3><p class="none">Pendiente</p>`;
      return `<h3>${l}${x.date?` <span class="meta">(${esc(x.date)})</span>`:""}</h3><table class="st"><tbody>`+GR.map(([g,ms])=>{const r=ms.filter(m=>x[m[0]]!=null);return r.length?`<tr><th colspan="2" style="text-align:left;color:var(--acc)">${g}</th></tr>`+r.map(m=>`<tr><th>${m[1]}</th><td>${nf(x[m[0]])}</td></tr>`).join(""):""}).join("")+`</tbody></table>`}).join("")}
  else b=`<dl class="idl"><dt>Fecha</dt><dd>${dayL(p.pub)}</dd><dt>Horario</dt><dd>${esc(p.time)||"Sin definir"}</dd><dt>Formato</dt><dd>${esc(p.fmt)}</dd><dt>Plataforma</dt><dd>${esc(p.plat)}</dd><dt>Categoría</dt><dd>${esc(p.cat)||"Sin definir"}</dd><dt>Objetivo</dt><dd>${esc(objOf(p))||"Sin definir"}</dd><dt>Acción esperada</dt><dd>${esc(p.act)||"Sin definir"}</dd>${p.notes?`<dt>Notas</dt><dd class="pre">${lnk(p.notes)}</dd>`:""}<dt>Insight</dt><dd class="pre">${p.insight?esc(p.insight):`<span class="none">${insBusy.has(p.id)?"Claude lo está pensando…":"Claude lo propone cuando hay idea o guion"}</span>`}</dd></dl>`;
  const ob=objOf(p),keep=$("#r-msg")?$("#r-msg").value:"",ked=$("#r-ed")?$("#r-ed").value:null;
  const tl=`<div class="rtools${rd.tab==="idea"?" fl":""}">${rd.tab==="script"&&txt&&!rd.edit&&!chatShown(p)?`<button class="ibt" style="--bg:#E4F36A;--fg:#2b3300" data-rsz="-0.15" aria-label="Letra más pequeña" title="Letra más pequeña">${IZM}</button><button class="ibt" style="--bg:#BFE3FF;--fg:#0b2e4a" data-rsz="0.15" aria-label="Letra más grande" title="Letra más grande">${IZP}</button>`:""}${txt&&!rd.edit&&!chatShown(p)&&(rd.tab==="script"||p.cap)?`<button class="ibt" style="--bg:#FFC2DC;--fg:#5a0c33" data-redit="" aria-label="Editar texto" title="Editar texto">${ICED}</button>`:""}${rd.tab==="idea"?`<button class="ibt" style="--bg:#FFC2DC;--fg:#5a0c33" data-rpedit="" aria-label="Editar post" title="Editar post">${ICED}</button>`:""}${rd.tab==="script"&&p.script&&smp?(rd.chat?`<button class="ibt" style="--bg:#FFB98A;--fg:#4a2000" data-rchatx="" aria-label="Volver al guion" aria-pressed="true" title="Volver al guion">${ICCH}</button>`:`<button class="ibt" style="--bg:#FFB98A;--fg:#4a2000" data-rchat="" aria-label="Reabrir chat con Claude" title="Reabrir chat con Claude">${ICCH}</button>`):""}${chatShown(p)&&lastBlock(rd.turns||[])?'<button class="ibt wide" style="--bg:#8A5CF0;--fg:#fff" data-cdone="" aria-label="Terminado" title="Dejar solo el guion">${ICOK}<span>Terminado</span></button>'.replace("${ICOK}",ICOK):""}</div>`;
  d.innerHTML=`<div class="rh"><div><span class="tdate">${dayL(p.pub)}</span><h2>${esc(p.title)}</h2><span class="meta">${esc(p.fmt)}${ob?" · Objetivo: "+esc(ob):""}${p.act?" · Acción: "+esc(p.act):""}</span></div><button class="btn" data-rclose="">Cerrar ✕</button></div>`
  +`<div class="rtabs">${tabs.map(([k,l])=>`<button data-rt="${k}" aria-pressed="${rd.tab===k}">${l}</button>`).join("")}</div>`
  
  +(rd.ask?`<div class="dr" style="margin:8px 0"><p class="meta" style="margin:0 0 6px">Pega esto en tu chat con Claude (donde investiga y guarda el guion aquí):</p><textarea id="r-ask" rows="3" readonly style="width:100%">${esc(rd.ask)}</textarea></div>`:"")+`<div class="rb">${tl}${b}</div>`;
  const mm=$("#r-msg");if(mm&&keep)mm.value=keep;{const ee=$("#r-ed");if(ee&&ked!==null)ee.value=ked}const lg=$("#chatlog");if(lg)lg.scrollTop=lg.scrollHeight}
function openR(id,tab){if(rd.ctl)rd.ctl.abort();{const q0=posts[id];if(q0&&!q0.insight&&!insTried.has(id)&&smp&&(q0.script||getDraft(q0))){insTried.add(id);setTimeout(()=>genInsight(id),0)}}const q=posts[id]||{};rd={id,tab,ask:"",edit:false,chat:false,turns:Array.isArray(q.chat)?q.chat.slice():[],busy:false,ctl:null};reader();const d=$("#rdlg");if(!d.open)d.showModal()}
function render(){
  $("#tidea").setAttribute("aria-pressed",view==="ideas");$("#tcal").setAttribute("aria-pressed",view==="cal");$("#tbrd").setAttribute("aria-pressed",view==="brd");
  $("#nav").style.display=view!=="ideas"?"flex":"none";
  $("#mes").textContent=cur.toLocaleDateString("es",{month:"long",year:"numeric"});
  $("#msg").innerHTML=ready&&view!=="ideas"&&!Object.keys(posts).length?'<p class="empty">Aún no hay piezas. Pulsa «Nueva pieza» o el + de un día del calendario para crear la primera.</p>':"";
  const keep={};document.querySelectorAll("[data-in]").forEach(i=>{keep[i.dataset.in]=i.value});
  const fa=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.in:null;
  const bd=$("#body"),sy=window.scrollY,sc0=bd.querySelector(".scroll"),sx=sc0?sc0.scrollLeft:0;bd.style.minHeight=bd.offsetHeight+"px";
  bd.innerHTML=view==="cal"?cal():view==="ideas"?ideasView():board();
  const sc1=bd.querySelector(".scroll");if(sc1)sc1.scrollLeft=sx;window.scrollTo(0,sy);bd.style.minHeight="";
  document.querySelectorAll("[data-in]").forEach(i=>{i.value=keep[i.dataset.in]||""});
  if(fa){const el=document.querySelector('[data-in="'+fa+'"]');if(el)el.focus({preventScroll:true})}
  {const ae=document.activeElement;if($("#rdlg").open&&!rd.edit&&rd.tab!=="files"&&!rd.busy&&!(ae&&ae.closest&&ae.closest("#rdlg")&&/^(TEXTAREA|INPUT)$/.test(ae.tagName)))reader()}
}
function ensureOpt(id,list,v){const el=$("#"+id),L=v&&!list.includes(v)?list.concat([v]):list;el.innerHTML='<option value="">Sin definir</option>'+L.map(x=>`<option>${esc(x)}</option>`).join("")}
function openD(p,date){
  editing=p||null;confirmDel=false;
  const v=p||{title:"",pub:date||"",plat:"Instagram",fmt:"Reel 7 a 15 seg",obj:"",status:"idea",rec:"",edit:"",link:"",notes:""};
  ensureOpt("f-obj",OBJ,v.obj);ensureOpt("f-act",ACT,v.act);$("#catlist").innerHTML=[...new Set(Object.values(cats).map(c=>c.name).filter(Boolean))].map(n=>`<option value="${esc(n)}">`).join("");
  F.forEach(k=>{$("#f-"+k).value=v[k]||""});
  $("#dtitle").textContent=p?"Editar pieza":"Nueva pieza";
  $("#del").style.display=p?"":"none";$("#del").textContent="Eliminar";$("#dlg").showModal();
}
function hidePop(){const o=document.getElementById("pop");if(o)o.remove()}
function showPop(chip,id){const q=posts[id];if(!q)return;const open=document.getElementById("pop");const same=open&&open.dataset.id===id;hidePop();if(same)return;
  const el=document.createElement("div");el.id="pop";el.className="pop";el.dataset.id=id;const cur=pcol(q)[0];
  el.innerHTML='<div class="sw">'+(q.kind==="prod"?PALX:PAL).map(c=>`<button type="button" style="background:${c[1]}" data-pcol="${c[0]}" data-pid="${esc(id)}" aria-label="${c[3]}" aria-pressed="${c[0]===cur}"></button>`).join("")+`</div><button type="button" class="ed" data-pedit="${esc(id)}">Editar</button>`;
  document.body.appendChild(el);const r=chip.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight;
  let x=Math.min(Math.max(8,r.left),innerWidth-w-8),y=r.bottom+6;if(y+h>innerHeight-8)y=Math.max(8,r.top-h-6);
  el.style.left=x+"px";el.style.top=y+"px"}
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#pop,.chip"))hidePop()});
document.addEventListener("click",e=>{
  const t=e.target.closest("button");if(!t)return;const d=t.dataset;
  if(d.chip){showPop(t,d.chip);return}
  else if(d.pcol){const q=posts[d.pid];hidePop();if(q)save({...q,color:d.pcol})}
  else if(d.pedit){hidePop();openD(posts[d.pedit])}
  else if(d.id)openD(posts[d.id]);
  else if(d.add!==undefined)openD(null,d.add);
  else if(d.rd){const i=d.rd.lastIndexOf("|");openR(d.rd.slice(0,i),d.rd.slice(i+1))}
  else if(d.rt){rd.tab=d.rt;rd.edit=false;reader()}
  else if(d.rsz){rsz=Math.min(3,Math.max(.9,rsz+ +d.rsz));try{localStorage.setItem("dd-rsz",rsz)}catch(e){}reader()}
  else if(d.redit!==undefined){rd.edit=true;reader();const e=$("#r-ed");if(e)e.focus()}
  else if(d.rcancel!==undefined){rd.edit=false;reader()}
  else if(d.rsave!==undefined){const p=posts[rd.id],e=$("#r-ed");if(p&&e){const k=rd.tab;rd.edit=false;save({...p,[k]:e.value.trim()})}}
  else if(d.rfsave!==undefined){const p=posts[rd.id];if(p){const g=id=>$("#"+id).value.trim();save({...p,final:g("r-final"),cover:g("r-cover"),files:g("r-files")});note("Guardado")}}
  else if(d.csend!==undefined){if(dic&&dic.active())dic.stop().catch(()=>{});const e=$("#r-msg");let t=e?e.value.trim():"";if(!t&&!(rd.turns||[]).length)t="Crea el primer borrador del guion con los datos de la pieza y su idea.";if(t){if(e)e.value="";csend(t)}}
  else if(d.cmic!==undefined){micToggle()}
  else if(d.rask!==undefined){const p=posts[rd.id];if(p){const dr=getDraft(p);rd.ask=`Haz el guion de la pieza «${p.title}» (id ${p.id}, ${p.fmt}, publica ${p.pub||"sin fecha"}, objetivo ${objOf(p)||"sin definir"}, acción esperada ${p.act||"sin definir"}). Investiga los datos en la web, escríbelo con mis reglas fijas y guárdalo en la pieza.${dr?" Idea: "+dr.slice(0,400):""}`;
    try{navigator.clipboard.writeText(rd.ask).then(()=>note("Copiado. Pégalo en tu chat con Claude"),()=>note("Selecciona el texto y cópialo"))}catch(x){note("Selecciona el texto y cópialo")}reader();const a=$("#r-ask");if(a){a.focus();a.select()}}}
  else if(d.rpin!==undefined){const e=$("#r-msg");if(e&&e.value.trim()){const t=e.value;e.value="";addRule(t)}else note("Escribe primero la regla en la caja y vuelve a pulsar")}
  else if(d.rdel!==undefined){delRule(d.rdel)}
  else if(d.cstop!==undefined){if(rd.ctl)rd.ctl.abort()}
  else if(d.cdone!==undefined){const b=flatScript(lastBlock(rd.turns)),p=posts[rd.id];if(b&&p){const v={...p,script:b};delete v.chat;delete v.insight;rd.turns=[];rd.chat=false;save(v);note("Guion guardado");insTried.add(rd.id);setTimeout(()=>genInsight(v.id),50)}}
  else if(d.rchat!==undefined){rd.chat=true;rd.turns=[];reader()}
  else if(d.rchatx!==undefined){rd.chat=false;rd.turns=[];reader()}
  else if(d.rclose!==undefined){$("#rdlg").close()}
  else if(d.rpedit!==undefined){const p=posts[rd.id];reopenId=rd.id;$("#rdlg").close();if(p)openD(p)}
  else if(d.view){setView(d.view)}
  else if(d.ia){addIdea(d.ia)}
  else if(d.ix){askDel(d.ix)}
  else if(d.ie){openI(d.ie)}
  else if(d.ex){exp.has(d.ex)?exp.delete(d.ex):exp.add(d.ex);render()}
  else if(d.cx){cx.has(d.cx)?cx.delete(d.cx):cx.add(d.cx);render()}
  else if(d.inf){inf.has(d.inf)?inf.delete(d.inf):inf.add(d.inf);render()}
  else if(d.infe){openInf(d.infe)}
  else if(d.open){ao.has(d.open)?ao.delete(d.open):ao.add(d.open);render();const f=$('[data-in="'+d.open+'"]');if(f)f.focus()}
  else if(d.close){ao.delete(d.close);nco.delete(d.close);render()}
  else if(d.rc){const i=d.rc.indexOf("|");rcCol=d.rc.slice(0,i);rcOld=d.rc.slice(i+1);$("#c-name").value=rcOld;$("#cdlg").showModal()}
  else if(d.nav){cur.setMonth(cur.getMonth()+ +d.nav);render()}
  else if(d.today!==undefined){cur=new Date();cur.setDate(1);render()}
});
$("#no").onclick=()=>{$("#dlg").close();if(reopenId){const r=reopenId;reopenId=null;openR(r,"idea")}};
$("#rdlg").addEventListener("close",()=>{rd.edit=false;if(rd.ctl)rd.ctl.abort()});
document.addEventListener("keydown",e=>{if(e.target.id==="r-msg"&&e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();const t=e.target.value.trim();if(t){e.target.value="";csend(t)}}});
$("#ino").onclick=()=>$("#idlg").close();$("#i-col").onchange=()=>fillCat("");$("#i-cat").onchange=()=>{const n=$("#i-catn");n.hidden=$("#i-cat").value!=="__new";if(!n.hidden)n.focus()};$("#iok").onclick=saveI;
$("#cno").onclick=()=>$("#cdlg").close();$("#cok").onclick=saveRC;
$("#cdel").onclick=()=>{const n=Object.values(ideas).filter(o=>o.col===rcCol&&o.cat===rcOld).length;$("#cdlg").close();
  $("#k-title").textContent="Eliminar categoría";$("#k-text").textContent="¿Estás seguro de eliminar esta categoría? («"+rcOld+"»)"+(n?" Sus "+n+" ideas no se borran: pasan a «Sin categoría».":"");$("#kdlg").showModal()};
let delI=null;
function askDel(id){const o=ideas[id]||{};delI=id;$("#k-title").textContent="Eliminar idea";$("#k-text").textContent="¿Estás seguro de eliminar esta idea? («"+(o.text||o.title||"sin título")+"»)";$("#kdlg").showModal()}
$("#idel").onclick=()=>{const id=eIdea;$("#idlg").close();askDel(id)};
$("#kno").onclick=()=>{delI=null;$("#kdlg").close()};
$("#kok").onclick=()=>{if(delI){const id=delI;delI=null;$("#kdlg").close();delIdea(id)}else delCat()};
$("#infno").onclick=()=>$("#infdlg").close();$("#infok").onclick=saveInf;
$("#i-col").innerHTML=IC.map(([k,l])=>`<option value="${k}">${l}</option>`).join("");
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.tagName==="INPUT"&&e.target.dataset.in)addIdea(e.target.dataset.in.split("-")[0])});
document.addEventListener("change",e=>{const d=e.target.dataset;if(!d)return;
  if(d.chk)setIdea(d.chk,e.target.checked);
  else if(d.sel){const k=d.sel;if(e.target.value==="__new")nco.add(k);else nco.delete(k);render();const n=$('[data-in="'+k+'-n"]');if(n)n.focus()}});
$("#ok").onclick=()=>{
  if(!$("#f-title").reportValidity())return;
  const v={...(editing||{status:"idea"})};F.forEach(k=>v[k]=$("#f-"+k).value.trim());
  v.id=editing?editing.id:"p"+Date.now().toString(36);$("#dlg").close();save(v);if(reopenId){const r=reopenId;reopenId=null;openR(r,"idea")}
};
$("#del").onclick=()=>{
  if(!confirmDel){confirmDel=true;$("#del").textContent="¿Seguro? Pulsa otra vez";return}
  $("#dlg").close();del(editing.id);
};
const VH={ideas:"ideas",cal:"calendario",brd:"tablero"},HV={ideas:"ideas",calendario:"cal",tablero:"brd"};
function setView(v){if(!VH[v])return;view=v;try{localStorage.setItem("dd-view",v)}catch(e){}try{if(location.hash!=="#"+VH[v])history.replaceState(null,"","#"+VH[v])}catch(e){}render()}
{const h=HV[location.hash.slice(1)];let s=null;try{s=localStorage.getItem("dd-view")}catch(e){}if(h)view=h;else if(VH[s])view=s}
addEventListener("hashchange",()=>{const h=HV[location.hash.slice(1)];if(h&&h!==view){view=h;render()}});
render();
let lastBadge=null;
const todayIso=()=>{const d=new Date();return iso(d.getFullYear(),d.getMonth(),d.getDate())};
function badge(){if(!("setAppBadge" in navigator))return;const t=todayIso(),n=Object.values(posts).filter(p=>p.pub===t).length;if(n===lastBadge)return;lastBadge=n;(n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{})}
DD.onReady(c=>{
  col=c.collection("posts");icol=c.collection("ideas");ccol=c.collection("cats");rcol=c.collection("rules");
  rcol.onSnapshot(s=>{rls=merge(s,rls);reader()},()=>{});
  ccol.onSnapshot(s=>{cats=merge(s,cats);render()},()=>note("No se pudieron cargar tus categorías."));
  icol.onSnapshot(s=>{ideas=merge(s,ideas);render()},()=>note("No se pudieron cargar tus ideas. Recarga la app."));
  col.onSnapshot(s=>{posts={};s.docs.forEach(d=>{posts[d.id]=d.data()});ready=true;render();badge();DD.signImgs(Object.values(posts).flatMap(p=>Array.isArray(p.imgs)?p.imgs:[])).then(n=>{if(n)render()})},()=>note("No se pudieron cargar tus piezas. Recarga la app."));
});
