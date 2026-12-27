// Versión web de Nuestra casa: entrada con correo y datos compartidos en Supabase.
// La clave de abajo es pública por diseño; los datos solo los leen los correos autorizados.
{
const URL_='https://agguducsbwnhepgozfvg.supabase.co',KEY='sb_publishable_4LSiZHEMoO93a8vgB0Pxsw_UHA4sLg2';
const sb=supabase.createClient(URL_,KEY,{auth:{storageKey:'nuestra-casa',detectSessionInUrl:false}});
const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{return null}};
// Enlace corto (#código de 8 letras y números) o el largo original (#casa=…).
const code=t=>/(?:^|#)([2-9a-hjkmnp-z]{8})$/.exec(t)?.[1]||/([0-9a-f]{48})/.exec(t)?.[1],inHash=()=>location.hash?code(location.hash):'';
if(inHash())store('casa-llave',inHash());
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';'),$=i=>document.getElementById(i);
let T={},L={},writes=0,timer,loading=null,again=false,offline=false;
const bad=e=>Object.assign(Error(e?.message||'red'),{code:e?.code==='42501'?'invalid_argument':/fetch|network|load failed/i.test(e?.message||'')?'unavailable':'error'});
const snap=c=>({docs:Object.entries(T[c]||{}).map(([id,d])=>({id,data:()=>({...d})})),metadata:{fromCache:false}});
const fire=c=>(L[c]||[]).forEach(f=>f(snap(c)));
async function pull(){const n={},w=writes;for(let i=0;;i+=1000){const{data,error}=await sb.from('docs').select('col,id,data').order('col').order('id').range(i,i+999);if(error)throw bad(error);for(const r of data)(n[r.col]??={})[r.id]=r.data;if(data.length<1000)break}if(w===writes)T=n;else again=true}
async function refresh(){if(loading){again=true;return}loading=pull();try{await loading;if(offline){offline=false;$('status').hidden=true}Object.keys(L).forEach(fire)}catch{offline=true;$('status').hidden=false;$('status').querySelector('p').textContent='Sin conexión. Lo que ves puede estar desactualizado.'}finally{loading=null;if(again){again=false;refresh()}}}
const soon=()=>{clearTimeout(timer);timer=setTimeout(refresh,200)};
// Guarda solo si nadie cambió el registro desde que se leyó. eq compara sin importar el orden de las claves.
const canon=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(canon):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v,eq=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const stale=()=>{soon();return Object.assign(Error('cambio'),{code:'conflict',msg:'La otra persona cambió esto recién. Ya se actualizó: revisa y prueba otra vez.'})};
async function save(c,id,d){const row={col:c,id,data:d,updated_at:new Date().toISOString()};
 if(c==='daily'){const{error}=await sb.from('docs').upsert(row);if(error)throw bad(error);return}
 const base=T[c]?.[id];
 for(let i=0;i<3;i++){const{data:cur,error}=await sb.from('docs').select('data,updated_at').eq('col',c).eq('id',id).maybeSingle();if(error)throw bad(error);
  if(cur&&eq(cur.data,d))return;
  if(!cur){if(base)throw stale();const{error:e}=await sb.from('docs').insert(row);if(!e)return;if(e.code!=='23505')throw bad(e);continue}
  if(!base||!eq(cur.data,base))throw stale();
  const{data:ok,error:e}=await sb.from('docs').update({data:d,updated_at:row.updated_at}).eq('col',c).eq('id',id).eq('updated_at',cur.updated_at).select('id');if(e)throw bad(e);if(ok.length)return}
 throw stale()}
const collection=c=>({
 doc:id=>{id=id||crypto.randomUUID();return{id,
  set:async d=>{d=JSON.parse(JSON.stringify(d));await save(c,id,d);writes++;(T[c]??={})[id]=d;fire(c);soon()},
  delete:async()=>{const{error}=await sb.from('docs').delete().eq('col',c).eq('id',id);if(error)throw bad(error);writes++;if(T[c])delete T[c][id];fire(c);soon()}}},
 onSnapshot:f=>{(L[c]??=[]).push(f);queueMicrotask(()=>f(snap(c)))}});

function gate(){return new Promise(done=>{
 const d=document.createElement('div');d.id='gate';document.body.append(d);
 const draw=()=>{d.innerHTML=`<form novalidate><h1>Nuestra casa</h1><p>Escribe tu correo para entrar.</p><label>Correo<input id="g-mail" type="email" autocomplete="email" inputmode="email" autocapitalize="none" value="${esc(store('casa-correo')||'')}"></label>${store('casa-llave')?'':'<label>Enlace de acceso<input id="g-link" autocapitalize="none" autocomplete="off" placeholder="Pega el enlace completo que recibiste"></label>'}<p id="g-err" role="alert" hidden></p><button class="main">Entrar</button></form>`;
  const f=d.firstChild,err=t=>{$('g-err').textContent=t;$('g-err').hidden=false};
  f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button'),email=$('g-mail').value.trim().toLowerCase(),k=store('casa-llave')||code(($('g-link')?.value||'').trim().toLowerCase());
   if(!/^\S+@\S+\.\S+$/.test(email))return err('Escribe tu correo completo.');if(!k)return err('Falta el enlace de acceso. Pídeselo a la otra persona: está en Ajustes.');
   b.disabled=true;b.textContent='Entrando…';
   try{const r=await fetch(URL_+'/functions/v1/casa',{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY},body:JSON.stringify({casa:k,email})}),j=await r.json();
    if(j.error==='enlace'){try{localStorage.removeItem('casa-llave')}catch{}draw();return $('g-err').hidden=false,$('g-err').textContent='Ese enlace de acceso ya no sirve. Pide el actual.'}
    if(j.error==='correo')return err('Ese correo no está autorizado para esta casa.');if(!j.token_hash)throw 0;
    const{error}=await sb.auth.verifyOtp({token_hash:j.token_hash,type:'email'});if(error)throw error;
    store('casa-llave',k);store('casa-correo',email);d.remove();done()}
   catch{err('No se pudo entrar. Revisa la conexión y prueba otra vez.')}finally{b.disabled=false;b.textContent='Entrar'}}};
 draw()})}

const ready=(async()=>{
 let{data:{session}}=await sb.auth.getSession();if(!session){await gate();({data:{session}}=await sb.auth.getSession())}
 await pull();
 if(!T.config&&!T.acceso){await sb.auth.signOut({scope:'local'});location.reload();return null}
 const me=T.config?.personas?.[session.user.email];if(me&&!store('nc-me'))store('nc-me',me);
 if(store('nc-auto')===null)store('nc-auto','1');
 sb.auth.onAuthStateChange(e=>{if(e==='SIGNED_OUT')location.reload()});
 sb.channel('casa').on('postgres_changes',{event:'*',schema:'public',table:'docs'},soon).subscribe(s=>{if(s==='SUBSCRIBED')soon()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)soon()});addEventListener('online',soon);
 return{collection}})();

// Contenido del día: efeméride de Wikipedia y una selección propia.
const PICKS=[['Los 80','Serie','2008','Una familia chilena vive los cambios de toda una década.'],['Machuca','Película','2004','La amistad entre dos niños de mundos distintos en el Santiago de 1973.'],['Una mujer fantástica','Película','2017','Una cantante defiende su derecho a despedirse de quien amaba.'],['Perfect Days','Película','2023','La belleza de una rutina sencilla en Tokio.'],['Detectorists','Serie','2014','Dos amigos, detectores de metal y mucho humor amable.'],['The Bear','Serie','2022','Un chef intenta salvar la caótica sandwichería de su familia.'],['Only Murders in the Building','Serie','2021','Tres vecinos investigan un crimen y graban un podcast.'],['Fleabag','Serie','2016','Humor filoso y honesto sobre una vida desordenada en Londres.'],['Relatos salvajes','Película','2014','Seis historias de gente que pierde la paciencia.'],['El secreto de sus ojos','Película','2009','Un caso sin cerrar y un amor pendiente en Buenos Aires.'],['Parásitos','Película','2019','Una familia se infiltra de a poco en la casa de otra.'],['Coco','Película','2017','Un niño músico busca su historia en la Tierra de los Muertos.'],['Entre navajas y secretos','Película','2019','Un detective peculiar interroga a una familia llena de motivos.'],['El gran hotel Budapest','Película','2014','Un conserje y su aprendiz envueltos en un robo elegante.'],['Chernobyl','Serie','2019','Cómo se vivió y se ocultó el desastre nuclear.'],['Dark','Serie','2017','Un pueblo alemán, un niño perdido y secretos entre generaciones.'],['Antes del amanecer','Película','1995','Dos desconocidos conversan toda una noche en Viena.'],['Amélie','Película','2001','Una joven parisina decide mejorar la vida de los demás.'],['El viaje de Chihiro','Película','2001','Una niña trabaja en una casa de baños para espíritus.'],['Better Call Saul','Serie','2015','Un abogado de poca monta se acerca al lado oscuro.'],['Schitt’s Creek','Serie','2015','Una familia rica lo pierde todo y parte de cero en un pueblo.'],['Severance','Serie','2022','Empleados que separan por completo su memoria laboral de la personal.'],['Nostalgia de la luz','Documental','2010','El desierto de Atacama une a astrónomos y a quienes buscan memoria.'],['Mi maestro el pulpo','Documental','2020','Un buzo entabla una relación inesperada con un pulpo.']];
const FACTS=['Los pulpos tienen tres corazones.','El desierto de Atacama es el desierto no polar más seco del mundo.','La miel bien cerrada puede durar años sin echarse a perder.','Un día en Venus dura más que un año en Venus.','Las nutrias marinas a veces se toman de las patas mientras duermen flotando.','Los plátanos son botánicamente bayas; las frutillas, no.','El corazón de una ballena azul puede pesar más de 100 kilos.','La papa se domesticó en los Andes hace miles de años.','Las abejas se avisan dónde hay flores con una danza.','La Luna se aleja de la Tierra casi 4 centímetros al año.'];
const HOT=['Picnic al atardecer en el parque más cercano.','Helado y caminata cuando baje el sol.','Cena fría en la terraza o junto a la ventana, sin teléfonos.','Preparen limonada y armen una noche de juegos de mesa.'],COLD=['Sopaipillas o queque casero y una película.','Tarde de café en un lugar que no conozcan.','Cocinen juntos una cazuela y dejen lista para dos días.','Una visita a un museo y once después.'];
const ASK=['¿Qué tradición de su infancia les gustaría mantener?','Si pudieran cenar con cualquier persona, ¿a quién invitarían?','¿Qué viaje repetirían mañana mismo?','¿Qué cosa pequeña les alegró esta semana?','¿Qué aprenderían si tuvieran un año libre?','¿Cuál fue su primera impresión del otro?','¿Qué canción pondrían para resumir este año?'];
const any=l=>l[Math.floor(Math.random()*l.length)];
async function json(prompt){const n=new Date(),p=x=>String(x).padStart(2,'0'),facts=[],links=[];
 try{const r=await fetch(`https://es.wikipedia.org/api/rest_v1/feed/onthisday/events/${p(n.getMonth()+1)}/${p(n.getDate())}`,{signal:AbortSignal.timeout(8000)}),l=(await r.json()).events.filter(e=>e.text&&e.year&&e.text.length<260&&!/asesin|muert|muere|masacre|atentado|bomb|ataque|accidente|terremoto|guerra|ejecu|víctima/i.test(e.text)),e=any(l);if(e){facts.push({t:'Un día como hoy, en '+e.year,x:e.text[0].toUpperCase()+e.text.slice(1)});links.push({title:'Wikipedia',url:`https://es.wikipedia.org/wiki/${n.getDate()}_de_${n.toLocaleDateString('es-CL',{month:'long'})}`})}}catch{}
 facts.push({t:'Dato curioso',x:any(FACTS)},{t:'Plan para hoy',x:any([9,10,11,0,1,2].includes(n.getMonth())?HOT:COLD)},{t:'Para conversar',x:any(ASK)});
 const mix=l=>l.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),fresh=PICKS.filter(x=>!prompt.includes(x[0]));
 const l=mix(fresh.length>=3?fresh:PICKS),one=k=>l.find(x=>x[1]===k),first=[one('Serie'),one('Película')].filter(Boolean),picks=[...first,...l.filter(x=>!first.includes(x))].slice(0,3).map(([title,kind,year,why])=>({title,kind,year,why,where:''}));
 return{facts,picks,links}}

const link=()=>location.origin+'/casa/#'+(T.acceso?.enlace?.token||''),cal=()=>URL_.replace('https:','webcal:')+'/functions/v1/casa?agenda='+(T.acceso?.agenda?.token||'');
window.casaWeb={
 agenda:()=>`<h2>Calendario del iPhone</h2><p style="margin:10px 0">Suscríbanse una vez en cada iPhone. Las actividades y las tareas con fecha aparecerán en Calendario, y los cambios que hagan aquí llegarán solos, con algo de demora.</p><a class="go" style="display:inline-block" href="${esc(cal())}">Agregar al Calendario</a><details><summary>¿No se abre en tu teléfono?</summary><ol><li>Copia el enlace con el botón de abajo.</li><li>En el iPhone: Ajustes, Apps, Calendario, Cuentas de Calendario, Agregar cuenta, Otra, Agregar calendario suscrito.</li><li>Pega el enlace.</li></ol><button data-act="copycal">Copiar enlace del calendario</button></details><p class="sub" style="margin-top:10px">Para agregar o cambiar actividades, usen esta app. Lo que anoten directo en Calendario no llega aquí.</p>`,
 settings:()=>`<li><div>Enlace de acceso<p>Sirve solo con los correos autorizados. No lo compartan con nadie más.</p></div><button data-act="copylink">Copiar</button></li><li><div>Tu sesión<p>${esc(store('casa-correo')||'')}</p></div><button data-act="bye">Salir</button></li>`,
 title:async id=>{const r=await fetch('https://open.spotify.com/oembed?url='+encodeURIComponent('https://open.spotify.com/track/'+id));if(!r.ok)throw 0;return String((await r.json()).title).slice(0,120)},
 acts:{copylink:()=>copy(link()),copycal:()=>copy(cal()),bye:()=>sb.auth.signOut({scope:'local'})}};
async function copy(t){const h=$('toast');try{await navigator.clipboard.writeText(t);h.textContent='Enlace copiado'}catch{h.textContent='El navegador no permitió copiar.'}h.hidden=false;setTimeout(()=>h.hidden=true,3000)}
window.claude={use:async n=>n==='db'?ready:n==='sample'?(await ready)&&{limits:async()=>({webSearch:true}),json}:null};
}
