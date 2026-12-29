// Versión web de Nuestra casa: entrada con correo y datos compartidos en Supabase.
// La clave de abajo es pública por diseño; los datos solo los leen los correos autorizados.
{
const URL_='https://agguducsbwnhepgozfvg.supabase.co',KEY='sb_publishable_4LSiZHEMoO93a8vgB0Pxsw_UHA4sLg2';
const sb=supabase.createClient(URL_,KEY,{auth:{storageKey:'nuestra-casa',detectSessionInUrl:false},global:{fetch:(u,o={})=>fetch(u,{...o,signal:o.signal||AbortSignal.timeout(15000)})}});
const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{return null}};
// Enlace corto (#código de 8 letras y números) o el largo original (#casa=…).
const code=t=>/(?:^|#)([2-9a-hjkmnp-z]{8})$/.exec(t)?.[1]||/([0-9a-f]{48})/.exec(t)?.[1],inHash=()=>location.hash?code(location.hash):'';
if(inHash())store('casa-llave',inHash());
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';'),$=i=>document.getElementById(i);
let T={},L={},writes=0,timer,loading=null,again=false,offline=false,joined=false;
const bad=e=>Object.assign(Error(e?.message||'red'),{sql:e?.code,code:e?.code==='42501'?'invalid_argument':/fetch|network|load failed|abort|time|signal|connection/i.test(e?.message||'')?'unavailable':'error'});
const snap=c=>({docs:Object.entries(T[c]||{}).map(([id,d])=>({id,data:()=>({...d})})),metadata:{fromCache:false}});
const fire=c=>(L[c]||[]).forEach(f=>f(snap(c)));
// Copia en el equipo: permite abrir y anotar sin señal. Los cambios esperan en una cola y se suben en orden.
const CK='casa-datos',QK='casa-cola',XK='casa-choques',read=k=>{try{return JSON.parse(store(k))}catch{return null}},drop=(...k)=>{try{k.forEach(x=>localStorage.removeItem(x))}catch{}};
const queue=()=>read(QK)||[],keep=()=>store(CK,JSON.stringify(T)),apply=(o,{c,id,d})=>{if(d===null){if(o[c])delete o[c][id]}else(o[c]??={})[id]=d};
async function pull(){const n={},w=writes;for(let i=0;;i+=1000){const{data,error}=await sb.from('docs').select('col,id,data').order('col').order('id').range(i,i+999);if(error)throw bad(error);for(const r of data)(n[r.col]??={})[r.id]=r.data;if(data.length<1000)break}
 if(!n.acceso){const{data:{session}}=await sb.auth.getSession();if(session)await sb.auth.signOut({scope:'local'});throw bad({message:'sin acceso'})}
 if(w!==writes)return again=true;queue().forEach(e=>apply(n,e));T=n;keep()}
async function refresh(){if(loading){again=true;return}loading=(async()=>{await flush();await pull()})();try{await loading;offline=false;join();Object.keys(L).forEach(fire)}catch{offline=true}finally{loading=null;net();if(again){again=false;refresh()}}}
let flushing=false;
async function flush(){if(flushing||!queue().length)return;flushing=true;try{if(!(await sb.auth.getSession()).data.session)throw bad({message:'network'});for(let e;e=queue()[0];){let lost=false;
  try{if(e.d===null)await erase(e.c,e.id);else await save(e.c,e.id,e.d,e.b)}catch(x){if(x.code!=='conflict'&&!/^2[23]/.test(x.sql||''))throw x;lost=true}
  writes++;const q=queue(),f=q[0];if(JSON.stringify(f)===JSON.stringify(e))q.shift();else if(f&&f.c===e.c&&f.id===e.id&&!lost)f.b=e.d??undefined;else if(f)q.shift();
  store(QK,JSON.stringify(q));if(lost)store(XK,JSON.stringify([...(read(XK)||[]),String(e.d?.name||e.d?.title||e.d?.note||'un cambio').slice(0,60)]))}}finally{flushing=false}}
function net(){const d=$('net');if(!d)return;const n=queue().length,x=read(XK)||[];d.hidden=!n&&!offline&&!x.length;
 d.innerHTML=`<div class="wrap"><p>${x.length?`No se subió ${esc(x.map(t=>'«'+t+'»').join(', '))}: la otra persona lo cambió mientras no tenías señal. Revísalo y anótalo otra vez si hace falta.`:n?`${offline?'Sin señal. ':''}${n===1?'1 cambio guardado en este equipo se subirá solo.':n+' cambios guardados en este equipo se subirán solos.'}`:'Sin señal. Puedes seguir anotando: se subirá al volver.'}</p>${x.length?'<button data-act="okclash">Entendido</button>':''}</div>`}
const soon=()=>{clearTimeout(timer);timer=setTimeout(refresh,200)};
// Guarda solo si nadie cambió el registro desde que se leyó. eq compara sin importar el orden de las claves.
const canon=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(canon):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v,eq=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const stale=()=>{soon();return Object.assign(Error('cambio'),{code:'conflict',msg:'La otra persona cambió esto recién. Ya se actualizó: revisa y prueba otra vez.'})};
async function save(c,id,d,base){const row={col:c,id,data:d,updated_at:new Date().toISOString()};
 if(c==='daily'){const{error}=await sb.from('docs').upsert(row);if(error)throw bad(error);return}
 for(let i=0;i<3;i++){const{data:cur,error}=await sb.from('docs').select('data,updated_at').eq('col',c).eq('id',id).maybeSingle();if(error)throw bad(error);
  if(cur&&eq(cur.data,d))return;
  if(!cur){if(base)throw stale();const{error:e}=await sb.from('docs').insert(row);if(!e)return;if(e.code!=='23505')throw bad(e);continue}
  if(!base||!eq(cur.data,base))throw stale();
  const{data:ok,error:e}=await sb.from('docs').update({data:d,updated_at:row.updated_at}).eq('col',c).eq('id',id).eq('updated_at',cur.updated_at).select('id');if(e)throw bad(e);if(ok.length)return}
 throw stale()}
const erase=async(c,id)=>{const{error}=await sb.from('docs').delete().eq('col',c).eq('id',id);if(error)throw bad(error)};
async function write(c,id,d){const b=T[c]?.[id];if(d)d=JSON.parse(JSON.stringify(d));
 if(!queue().length&&navigator.onLine!==false)try{await(d===null?erase(c,id):save(c,id,d,b));writes++;apply(T,{c,id,d});keep();fire(c);return soon()}catch(e){if(e.code!=='unavailable')throw e;offline=true}
 const q=queue(),i=q.findIndex(e=>e.c===c&&e.id===id);if(i<0)q.push({c,id,d,b});else q[i].d=d;
 store(QK,JSON.stringify(q));if(JSON.stringify(queue())!==JSON.stringify(q))throw Object.assign(Error('lleno'),{code:'quota_exceeded'});
 writes++;apply(T,{c,id,d});keep();fire(c);net();if(navigator.onLine===false)offline=true;else soon()}
const collection=c=>({
 doc:id=>{id=id||crypto.randomUUID();return{id,set:d=>write(c,id,d),delete:()=>write(c,id,null)}},
 onSnapshot:f=>{(L[c]??=[]).push(f);queueMicrotask(()=>f(snap(c)))}});

// Funciones del servidor. Con sesión, se envía para comprobar que es un miembro de la casa.
async function api(accion,b={},fn='casa'){const{data:{session}}=await sb.auth.getSession();let r;try{r=await fetch(URL_+'/functions/v1/'+fn,{method:'POST',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json',apikey:KEY,...(session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify({accion,...b})})}catch{throw Error('red')}
 const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw Error(j.error||'servidor');return j}
const ios=/iPhone|iPad/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1,alone=()=>navigator.standalone===true||matchMedia('(display-mode:standalone)').matches;
const device=()=>(/iPhone/.test(navigator.userAgent)?'iPhone':ios?'iPad':/Android/.test(navigator.userAgent)?'Android':/Mac/.test(navigator.userAgent)?'Mac':/Windows/.test(navigator.userAgent)?'Windows':'Equipo')+(alone()?', app instalada':'');
// Entrada: enlace de la casa, correo de la lista y aprobación desde otro equipo que ya está dentro.
function gate(){return new Promise(done=>{
 const d=document.createElement('div');d.id='gate';document.body.append(d);let run=0;
 const enter=async(h,k,email)=>{const{error}=await sb.auth.verifyOtp({token_hash:h,type:'email'});if(error)throw error;store('casa-llave',k);store('casa-correo',email);run++;d.remove();done()};
 const MSG={correo:'Ese correo no está autorizado para esta casa.',rescate:'La clave de rescate no es correcta.',espera:'Hay demasiados intentos. Prueba en 10 minutos.',rechazado:'No aprobaron la entrada de este equipo.',vencido:'Pasaron 10 minutos sin respuesta. Prueba otra vez.'};
 const wait=async(k,email)=>{const me=++run,a=await api('entrar',{casa:k,email,aparato:device()});if(me!==run)return;
  d.innerHTML=`<form novalidate><h1>Falta aprobar este equipo</h1><p>Abre Nuestra casa en un teléfono o computador donde ya entraste, tú o la otra persona, y aprueba este número:</p><p class="num">${esc(a.numero)}</p><p>Esta pantalla avanza sola.</p><button type="button" id="g-back">Volver</button></form>`;$('g-back').onclick=()=>{run++;draw()};
  while(me===run){await new Promise(r=>setTimeout(r,2500));if(me!==run)return;try{const r=await api('espera',{id:a.id,secreto:a.secreto});if(r.token_hash&&me===run)return await enter(r.token_hash,k,email)}catch(e){if(e.message!=='red'){run++;draw(MSG[e.message]||'No se pudo entrar. Prueba otra vez.')}}}};
 const draw=(msg='',resc=false)=>{d.innerHTML=`<form novalidate><h1>Nuestra casa</h1><p>Escribe tu correo para entrar.</p><label>Correo<input id="g-mail" type="email" autocomplete="email" inputmode="email" autocapitalize="none" value="${esc(store('casa-correo')||'')}"></label>${store('casa-llave')?'':'<label>Enlace de acceso<input id="g-link" autocapitalize="none" autocomplete="off" placeholder="Pega el enlace completo que recibiste"></label>'}${resc?'<label>Clave de rescate<input id="g-resc" autocapitalize="none" autocomplete="off" placeholder="12 letras y números"></label>':''}<p id="g-err" role="alert" ${msg?'':'hidden'}>${esc(msg)}</p><button class="main">Entrar</button>${resc?'':'<button type="button" class="link" id="g-alt">No tengo otro equipo a mano</button>'}</form>`;
  const f=d.firstChild,err=t=>{$('g-err').textContent=t;$('g-err').hidden=false};if(!resc)$('g-alt').onclick=()=>{const m=$('g-mail').value,l=$('g-link')?.value;draw('',true);$('g-mail').value=m;if(l&&$('g-link'))$('g-link').value=l};
  f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button.main'),email=$('g-mail').value.trim().toLowerCase(),k=store('casa-llave')||code(($('g-link')?.value||'').trim().toLowerCase()),rescate=$('g-resc')?.value.trim();
   if(!/^\S+@\S+\.\S+$/.test(email))return err('Escribe tu correo completo.');if(!k)return err('Falta el enlace de acceso. Pídeselo a la otra persona: está en Ajustes.');if(resc&&!rescate)return err('Escribe la clave de rescate. Está en Ajustes de cualquier equipo que ya entró.');
   b.disabled=true;b.textContent='Entrando…';
   try{if(rescate)await enter((await api('entrar',{casa:k,email,rescate})).token_hash,k,email);else await wait(k,email)}
   catch(x){if(x.message==='enlace'){drop('casa-llave');return draw('Ese enlace de acceso ya no sirve. Pide el actual.')}err(MSG[x.message]||'No se pudo entrar. Revisa la conexión y prueba otra vez.')}finally{b.disabled=false;b.textContent='Entrar'}}};
 draw()})}

function join(){if(joined)return;joined=true;
 sb.channel('casa').on('postgres_changes',{event:'*',schema:'public',table:'docs'},soon).subscribe(s=>{if(s==='SUBSCRIBED')soon()});
 setInterval(()=>{if(queue().length||offline)soon()},20000);sync();loadCals()}
const ready=(async()=>{
 const n=document.createElement('div');n.id='net';n.setAttribute('role','status');n.hidden=true;$('status').after(n);const a=document.createElement('div');a.id='ask';a.setAttribute('role','alert');a.hidden=true;document.body.append(a);
 (L.acceso??=[]).push(asks);
 sb.auth.onAuthStateChange(e=>{if(e==='SIGNED_OUT'){drop(CK,'casa-cal');location.reload()}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)soon()});addEventListener('online',soon);addEventListener('offline',()=>{offline=true;net()});
 const had=read(CK);
 if(had?.acceso&&store('nuestra-casa')){T=had;queue().forEach(e=>apply(T,e));setTimeout(refresh,0);return{collection}}
 let{data:{session}}=await sb.auth.getSession();if(!session){await gate();({data:{session}}=await sb.auth.getSession())}
 await flush().catch(()=>{});await pull();
 const me=T.config?.personas?.[session.user.email];if(me&&!store('nc-me'))store('nc-me',me);
 if(store('nc-auto')===null)store('nc-auto','1');
 join();net();asks();return{collection}})();
// Equipos que esperan aprobación.
function asks(){const l=Object.entries(T.acceso||{}).filter(([k,v])=>k.startsWith('equipo_')&&Date.now()-v.at<6e5),a=$('ask');a.hidden=!l.length;a.innerHTML=l.map(([k,v])=>`<div><p><b>¿Dejas entrar a este equipo?</b></p><p>${esc(v.aparato||'Equipo')}, con ${esc(v.email)}. Debe mostrar el número <b>${esc(v.numero)}</b>.</p><div class="acts"><button data-act="decide" data-id="${esc(k.slice(7))}">Rechazar</button><button class="main" data-act="decide" data-id="${esc(k.slice(7))}" data-n="1">Aprobar</button></div></div>`).join('')}
// Avisos del teléfono.
let reg=null,sub=null;
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(async x=>{reg=x;sub=await x.pushManager?.getSubscription()||null}).catch(()=>{});
const canPush=()=>'PushManager'in window&&'Notification'in window&&!!reg;
const sync=()=>{const k=(store('nc-me')||'')+new Date().toDateString();setTimeout(()=>{if(sub&&store('casa-aviso')!==k)api('avisar',{sub:sub.toJSON(),persona:store('nc-me')||'',callado:true}).then(()=>store('casa-aviso',k)).catch(()=>{})},3000)};
// Calendarios personales: se leen por mes y se guarda la última copia.
const C={list:[],m:{},err:[],...(read('casa-cal')||{})},at={},mon=(m,n)=>{const[y,k]=m.split('-').map(Number);return new Date(Date.UTC(y,k-1+n,1,12)).toISOString().slice(0,7)};
let repaint=()=>{};
const loadCals=()=>api('calendarios').then(r=>{C.list=r.lista;keepCal();if(!C.list.length)C.m={};repaint()}).catch(()=>{});
const keepCal=()=>store('casa-cal',JSON.stringify({list:C.list,m:C.m}));
async function loadCal(m,force){if(!C.list.length||!force&&Date.now()-(at[m]||0)<6e5)return;at[m]=Date.now();const end=new Date(Date.parse(mon(m,1)+'-01T12:00:00Z')-864e5).toISOString().slice(0,10);
 try{const r=await api('actividades',{desde:m+'-01',hasta:end});for(const k of Object.keys(C.m))if(k<mon(m,-2)||k>mon(m,3))delete C.m[k];C.m[m]=r.actividades;C.err=r.fallas;keepCal();repaint()}catch{at[m]=0}}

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
const fail={red:'No hay conexión. Prueba otra vez.',enlace:'Ese enlace no sirve. Debe ser de Google, iCloud u Outlook.',lectura:'No se pudo leer ese calendario. Revisa que copiaste el enlace completo.',muchos:'Ya hay seis calendarios. Quita uno primero.',sesion:'La sesión venció. Sal y vuelve a entrar.'},why=e=>Error(fail[e.message]||'No se pudo completar. Prueba otra vez.');
// Recetas: la búsqueda y el permiso del iPad los atiende la función «cocina».
const COOK={red:'No hay conexión. Las recetas guardadas se pueden ver igual.',enlace:'Ese enlace no sirve. Copia la dirección completa de la receta.',sin_receta:'Esa página no trae la receta ordenada. Puedes escribirla a mano.',sitio:'El sitio de recetas no respondió. Prueba con otra.',espera:'Muchas búsquedas seguidas. Prueba en un minuto.',texto:'Escribe qué quieres cocinar.',sin_clave:'Falta activar la búsqueda de videos.',cuota:'Por hoy se acabaron las búsquedas gratis de videos.',clave_mala:'Google no acepta esa clave. Revisa que esté completa y que YouTube Data API v3 esté habilitada.',videos:'YouTube no respondió. Prueba otra vez.',sesion:fail.sesion};
const cocina=(a,b)=>api(a,b,'cocina').catch(e=>{throw Object.assign(Error(),{msg:COOK[e.message]||'No se pudo completar. Prueba otra vez.'})});
const day=t=>new Date(t).toLocaleDateString('es-CL',{day:'numeric',month:'long'});
// Perfil privado: vive en otra tabla y nunca se guarda en este equipo. La base exige la clave personal en cada sesión.
const PF={red:'No hay conexión. El perfil necesita internet.',mala:'La clave no es correcta.',espera:'Muchos intentos seguidos. Prueba en 15 minutos.',corta:'La clave debe tener al menos 8 caracteres.',ya:'Tu perfil ya existe. Entra con tu clave.',cerrado:'El perfil se cerró. Ábrelo otra vez con tu clave.',sesion:'La sesión venció. Sal y vuelve a entrar.'};
const pfail=k=>Object.assign(Error(k),{k,msg:PF[k]||'No se pudo completar. Prueba otra vez.'}),pchk=e=>{if(e)throw pfail(bad(e).code==='unavailable'?'red':e.code==='42501'?'cerrado':'')};
const rpc=async(f,a)=>{const{data,error}=await sb.rpc('perfil_'+f,a);pchk(error);if(data?.r&&data.r!=='ok')throw pfail(data.r);return data};
const perfil={rpc,
 cargar:async()=>{const e=await rpc('estado'),o={movs:{},incomes:{},budgets:{},rules:{}};const{data:{session}}=await sb.auth.getSession();e.yo=T.config?.personas?.[session?.user.email]||'';e.correo=session?.user.email||'';
  if(e.abierto)for(let i=0;;i+=1000){const{data,error}=await sb.from('propios').select('col,id,data').order('col').order('id').range(i,i+999);pchk(error);for(const x of data)o[x.col][x.id]={...x.data,id:x.id};if(data.length<1000)break}
  return{...e,datos:o}},
 poner:async(col,id,{id:_,...data})=>{const{error}=await sb.from('propios').upsert({col,id,data,updated_at:new Date().toISOString()});pchk(error)},
 quitar:async(col,id)=>{const{error}=await sb.from('propios').delete().eq('col',col).eq('id',id);pchk(error)},
 // Programa que cada uno instala en su propio Gmail. Lee solo los avisos del banco y entrega monto, detalle y fecha.
 programa:(enlace,yo)=>`// Nuestra casa: entrega a tu perfil los avisos de BancoEstado, Mercado Pago e Itaú. No compartas este código: incluye tu llave.
var URL_CASA = '${URL_}/rest/v1/rpc/perfil_recibir', CLAVE = '${KEY}', LLAVE = '${enlace}';
var YO = ${JSON.stringify(yo)};
${leer.toString()}
function revisar() {
  var movs = [], desde = Date.now() - 4 * 864e5;
  GmailApp.search('{from:notificaciones@correo.bancoestado.cl from:noreply@correo.bancoestado.cl from:info@mercadopago.cl from:info@mercadopago.com from:transferencias@itau.cl} newer_than:3d', 0, 100).forEach(function (h) {
    h.getMessages().forEach(function (m) {
      if (m.getDate().getTime() < desde) return;
      var x = leer(m.getFrom(), m.getSubject(), m.getPlainBody() || m.getBody().replace(/<style[\\s\\S]*?<\\/style>|<[^>]+>/g, ' '), YO);
      if (x) { x.id = 'mp-' + m.getId(); x.date = Utilities.formatDate(m.getDate(), 'America/Santiago', 'yyyy-MM-dd'); movs.push(x); }
    });
  });
  for (var i = 0; i < movs.length; i += 100) {
    var r = UrlFetchApp.fetch(URL_CASA, { method: 'post', contentType: 'application/json', headers: { apikey: CLAVE }, payload: JSON.stringify({ enlace: LLAVE, movimientos: movs.slice(i, i + 100) }) });
    if (JSON.parse(r.getContentText()).r !== 'ok') throw new Error('La llave ya no sirve. Copia el programa otra vez desde tu perfil.');
  }
}
function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('revisar').timeBased().everyMinutes(10).create();
  revisar();
}
`};
function leer(de, asunto, cuerpo, yo) {
  var t = cuerpo.replace(/&nbsp;|[\u00a0*|#]/g, ' ').replace(/\s+/g, ' ').trim(), n = function (s) { return Number(s.replace(/\D/g, '')); }, m, a;
  var pal = function (s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter(Boolean); };
  // A un mismo correo pueden llegar avisos de otra persona: el titular del aviso debe calzar con el nombre completo.
  var mio = function (s) { var y = pal(yo), p = pal(s); return p.length > 1 && p.every(function (x) { return y.indexOf(x) >= 0; }); };
  var es = function (d) { return new RegExp('(^|<)' + d.replace(/\./g, '\\.') + '>?$', 'i').test(de.trim()); };
  if (es('notificaciones@correo.bancoestado.cl')) {
    m = /^(.+?) Se ha realizado (?:una )?compra(?: [\w-]+)? por \$ ?([\d.]+) en (.+?) asociado a su tarjeta/i.exec(t);
    return m && mio(m[1]) ? { amount: n(m[2]), kind: 'gasto', note: m[3].replace(/^DL( \*|\*| )/i, '').replace(/ CL$/, '').trim() } : null;
  }
  if (es('noreply@correo.bancoestado.cl')) {
    m = /Estimado\(a\) (.+?) Acabas de realizar una Transferencia.+?Monto transferido: ?\$ ?([\d.]+).+?Hacia: ?Nombre: ?(.+?) ?RUT:/i.exec(t);
    return m && mio(m[1]) ? { amount: n(m[2]), kind: 'gasto', note: 'Transferencia a ' + m[3] } : null;
  }
  if (es('transferencias@itau.cl')) {
    m = /cliente (.+?) ?, ha instruido una transferencia.+?Titular Cuenta: ?(.+?) Monto: ?\$ ?([\d.]+)/i.exec(t);
    return m && mio(m[2]) ? { amount: n(m[3]), kind: 'ingreso', note: 'Transferencia de ' + m[1] } : null;
  }
  if (!es('info@mercadopago.cl') && !es('info@mercadopago.com')) return null;
  if (/Enviamos tu transferencia/i.test(asunto) && (m = /transferencia de \$ ?([\d.]+)/i.exec(t))) {
    a = /Nombre y apellido: ?(.+?) ?Entidad:/i.exec(t);
    return { amount: n(m[1]), kind: 'gasto', note: 'Transferencia a ' + (a ? a[1] : 'otra cuenta') };
  }
  // Si se pagó con la tarjeta de un banco, ese banco ya avisa: solo cuenta lo pagado con dinero de Mercado Pago.
  if ((a = /^Pago aprobado en (.+)/i.exec(asunto)) && (m = /Pagaste \$ ?([\d.]+) Dinero disponible/i.exec(t))) return { amount: n(m[1]), kind: 'gasto', note: a[1].trim() };
  if (/devolvi|devuelto/i.test(asunto) && (m = /(?:devoluci[oó]n|pago) de \$ ?([\d.]+)/i.exec(t))) {
    a = /^(.+?) te devolvi/i.exec(asunto);
    return { amount: n(m[1]), kind: 'ingreso', note: 'Devolución' + (a ? ' de ' + a[1] : '') };
  }
  return null;
}
window.casaWeb={
 perfil,
 cocina,loadCal,extra:d=>(C.m[d.slice(0,7)]||[]).filter(x=>x.days.includes(d)),onCal:f=>repaint=f,
 forms:({need,text,people})=>({
  extcal:()=>({t:'Conectar un calendario',f:[['nombre','Nombre','text',''],['url','Enlace del calendario','link',''],['persona','De quién es',[['both','De los dos'],...people()],store('nc-me')||'both']],html:'<details><summary>Dónde está el enlace en Google</summary><ol><li>En un computador, abre calendar.google.com.</li><li>Entra a la configuración de tu calendario, en la columna izquierda.</li><li>Baja a «Integrar el calendario» y copia la «Dirección secreta en formato iCal».</li></ol></details><details><summary>Dónde está en iCloud</summary><ol><li>En Calendario del iPhone, toca «Calendarios» y la «i» del que quieras.</li><li>Activa «Calendario público» y usa «Compartir enlace».</li><li>Ese enlace permite verlo a cualquiera que lo tenga.</li></ol></details>',note:'Solo se leen las actividades; aquí no se modifican. Las verán los dos.',ok:'Conectar',
   go:v=>{const b={nombre:need(text(v.nombre),'Escribe un nombre.'),url:need(text(v.url),'Pega el enlace.'),persona:v.persona};return async()=>{let c;try{c=await api('calendario',b)}catch(e){throw Object.assign(why(e),{msg:why(e).message})}C.list.push({id:c.id,nombre:c.nombre,persona:c.persona});keepCal();for(const m in at)delete at[m];repaint()}}}),
  restaurar:(r,l)=>({t:'Restaurar un respaldo',f:[['id','Respaldo',l.map(x=>[x.id,`${day(x.creado)}: ${x.motivo.toLowerCase()}, ${x.cantidad} registros`]),l[0]?.id]],note:'Reemplaza todos los datos de la casa, para los dos. Antes se guarda un respaldo de cómo están ahora.',ok:'Restaurar',go:v=>async()=>{if(queue().length)throw Object.assign(Error(),{msg:'Hay cambios sin subir. Espera a tener señal.'});try{await api('restaurar',{id:v.id})}catch(e){throw Object.assign(Error(),{msg:why(e).message})}await refresh()}}),
  instalar:()=>{const k=T.acceso?.enlace?.token;if(k)history.replaceState(null,'','#'+k);return{t:'Agregar a la pantalla de inicio',f:[],html:ios?'<ol><li>Toca Compartir, el cuadrado con una flecha.</li><li>Elige «Agregar a inicio» y confirma.</li><li>Abre la app desde el ícono nuevo y escribe tu correo.</li><li>Aprueba el número desde esta misma pantalla.</li><li>En el ícono nuevo, entra a Ajustes y activa los avisos.</li></ol>':'<p>En el menú del navegador, elige «Instalar» o «Agregar a la pantalla de inicio».</p>',ok:null}}}),
 agenda:()=>`<div class="head"><h2>Sus calendarios</h2><button data-act="new" data-id="extcal">Conectar</button></div>${C.list.length?`<ul style="margin-bottom:32px">${C.list.map(x=>`<li><div>${esc(x.nombre)}${C.err.includes(x.nombre)?'<p class="late">No se está actualizando. Revisa el enlace.</p>':''}</div><button class="bad" data-act="offcal" data-id="${esc(x.id)}">Quitar</button></li>`).join('')}</ul>`:'<p class="sub" style="margin-bottom:32px">Conecten su calendario de Google, iCloud u Outlook para ver aquí sus actividades.</p>'}<h2>Ver esta agenda en el iPhone</h2><p style="margin:10px 0">Suscríbanse una vez en cada iPhone. Las actividades, las tareas con fecha y las cuentas por vencer aparecerán en Calendario, y los cambios que hagan aquí llegarán solos, con algo de demora.</p><a class="go" style="display:inline-block" href="${esc(cal())}">Agregar al Calendario</a><details><summary>¿No se abre en tu teléfono?</summary><ol><li>Copia el enlace con el botón de abajo.</li><li>En el iPhone: Ajustes, Apps, Calendario, Cuentas de Calendario, Agregar cuenta, Otra, Agregar calendario suscrito.</li><li>Pega el enlace.</li></ol><button data-act="copycal">Copiar enlace del calendario</button></details><p class="sub" style="margin-top:10px">Para agregar o cambiar actividades, usen esta app. Lo que anoten en otro calendario se verá aquí si lo conectan arriba.</p>`,
settings:()=>`<li><div>Avisos en este equipo<p>${sub?'Activados: a las 9:00, si algo vence hoy o mañana.':canPush()?'A las 9:00, si algo vence hoy o mañana.':ios&&!alone()?'En iPhone funcionan al agregar la app a la pantalla de inicio.':'Este navegador no permite avisos.'}</p></div>${sub?'<button data-act="nopush">Desactivar</button>':canPush()?'<button class="main" data-act="push">Activar</button>':''}</li>${alone()?'':'<li><div>App en la pantalla de inicio<p>Se abre como una app, también sin señal.</p></div><button data-act="new" data-id="instalar">Cómo hacerlo</button></li>'}<li><div>Respaldo automático<p>Se guarda uno cada lunes.</p></div><button data-act="backups">Restaurar</button></li><li><div>Enlace de acceso<p>Cada equipo nuevo necesita además que lo aprueben desde uno que ya entró.</p></div><button data-act="copylink">Copiar</button></li><li><div>Clave de rescate<p>Sirve para entrar si pierden todos los equipos. Guárdenla fuera de la app.</p></div><button data-act="copyresc">Copiar</button></li><li><div>Tu sesión<p>${esc(store('casa-correo')||'')}</p></div><button data-act="bye">Salir</button></li>`,
 title:async id=>{const r=await fetch('https://open.spotify.com/oembed?url='+encodeURIComponent('https://open.spotify.com/track/'+id));if(!r.ok)throw 0;return String((await r.json()).title).slice(0,120)},
 acts:{copylink:()=>copy(link()),copycal:()=>copy(cal()),copyresc:()=>copy(T.acceso?.rescate?.token||'','Clave copiada'),okclash:()=>{drop(XK);net()},
  bye:async()=>{if(queue().length)return say('Hay cambios sin subir. Espera a tener señal antes de salir.');if(sub)try{await api('noavisar',{endpoint:sub.endpoint});await sub.unsubscribe()}catch{}drop(CK,'casa-cal','nc-me','casa-aviso');await sb.auth.signOut({scope:'local'})},
  decide:async d=>{try{await api('decidir',{id:d.id,ok:!!d.n});say(d.n?'Equipo aprobado':'Equipo rechazado')}catch(e){say(e.message==='vencido'?'Esa solicitud ya venció.':why(e).message)}if(T.acceso)delete T.acceso['equipo_'+d.id];asks();soon()},
  push:async()=>{try{if(await Notification.requestPermission()!=='granted')return say('No diste permiso para los avisos. Se cambia en los ajustes del teléfono.');const{clave}=await api('clave');sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:clave});const r=await api('avisar',{sub:sub.toJSON(),persona:store('nc-me')||''});say(r.ok?'Avisos activados. Debería llegar uno de prueba.':'Quedaron activados, pero el aviso de prueba no salió.')}catch(e){if(sub){await sub.unsubscribe().catch(()=>{});sub=null}say(why(e).message)}repaint()},
  nopush:async()=>{try{await api('noavisar',{endpoint:sub.endpoint});await sub.unsubscribe();sub=null;drop('casa-aviso');say('Avisos desactivados')}catch(e){say(why(e).message)}repaint()},
  offcal:async d=>{try{await api('sincalendario',{id:d.id});C.list=C.list.filter(x=>x.id!==d.id);C.m={};for(const m in at)delete at[m];keepCal();say('Calendario quitado')}catch(e){say(why(e).message)}repaint()},
  backups:async(d,form)=>{try{const{lista}=await api('respaldos');form('restaurar',null,lista)}catch(e){say(why(e).message)}}}};
function say(t){const h=$('toast');h.textContent=t;h.hidden=false;setTimeout(()=>h.hidden=true,4500)}
async function copy(t,m='Enlace copiado'){try{await navigator.clipboard.writeText(t);say(m)}catch{say('El navegador no permitió copiar.')}}
window.claude={use:async n=>n==='db'?ready:n==='sample'?(await ready)&&{limits:async()=>({webSearch:true}),json}:null};
}
