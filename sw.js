// Abre la app sin señal y muestra los avisos. Los datos no pasan por aquí.
const V='casa-2a3cdec2',SHELL=['./','supabase.js','web.js?v=bdefb43f','icono.png','app.webmanifest'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k.startsWith('casa-')&&k!==V&&k!=='casa-letra').map(k=>caches.delete(k)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
 if(r.mode==='navigate'&&u.href.startsWith(registration.scope))return e.respondWith((async()=>{const c=await caches.open(V),old=await c.match('./');try{const n=await fetch(r,{signal:AbortSignal.timeout(old?3000:20000)});if(n.ok)return n}catch{}return old||Response.error()})());
 if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))return e.respondWith(caches.open('casa-letra').then(async c=>await c.match(r)||fetch(r).then(n=>{if(n.ok||n.type==='opaque')c.put(r,n.clone());return n})));
 if(u.origin===location.origin&&u.href.startsWith(registration.scope))e.respondWith(caches.open(V).then(async c=>await c.match(r)||fetch(r)))});
addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(registration.showNotification(d.title||'Nuestra casa',{body:d.body||'',icon:'icono.png',badge:'icono.png',tag:d.tag,data:{url:d.url}}))});
addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const w=l.find(c=>c.url.startsWith(registration.scope));return w?w.focus():clients.openWindow(registration.scope)}))});
