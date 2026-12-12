const $=id=>document.getElementById(id),GG=['Domenica','Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato'],SETT=[1,2,3,4,5,6,0];
let vista='',disegno='',s={},prog=null,giorno=1,copie=[],bozza=[],cambiato=false,man=20,timer=0,occupato=false;
const get=k=>{try{return (k=='ss'?sessionStorage:localStorage).getItem(k)||''}catch(e){return ''}};
const put=(k,v)=>{try{(k=='ss'?sessionStorage:localStorage).setItem(k,v)}catch(e){}};
let tk=get('tk'),ss=get('ss');
const R=window.remoto; // presente solo nella pagina per fuori casa: usa MQTT al posto della rete locale
async function api(u,post,extra){let r,d;
if(R){r=await R.manda(tk,u,post,ss,(extra||{})['X-Password']||'');d=r.d}
else{try{r=await fetch(u,{method:post?'POST':'GET',headers:{'X-Token':tk,'X-Session':ss,...extra}});d=await r.json()}catch(e){throw Error('Non riesco a raggiungere la scheda. Sei collegato al Wi-Fi di casa?')}}
if(r.status!=200){if(r.status==401&&u!='/api/login'){ss='';put('ss','');login()}
if(r.status==403&&u!='/api/pair'){tk='';put('tk','');abbina()}throw Error(d.error)}return d}
const msg=(t,dura)=>{clearTimeout(timer);$('msg').textContent=t||'';if(t)timer=setTimeout(()=>$('msg').textContent='',dura||5000)};
const fail=e=>msg(e.message,8000);
const gradi=t=>(+t).toFixed(1).replace('.',',').replace(',0','')+'°',hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const ora=t=>new Date(t*1000).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});
// Ridisegna solo se qualcosa e' cambiato, cosi' non si perdono tocchi e focus
function mostra(v,html){const nuova=v!=vista;vista=v;$('nav').hidden=v=='login'||v=='abbina';
document.querySelectorAll('[data-n]').forEach(b=>{b.dataset.n==(v=='man'?'casa':v)?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});
document.body.classList.toggle('acceso',v=='casa'&&!!s.ready&&!!s.heating);
if(!nuova&&html==disegno)return false;disegno=html;$('m').innerHTML=html;if(nuova)scrollTo(0,0);return true}
function on(sel,f){document.querySelectorAll(sel).forEach(b=>b.onclick=()=>f(b))}
function modulo(f){$('f').onsubmit=e=>{e.preventDefault();f()}}

function collega(){vista='';mostra('abbina',`<h1>Collega questo telefono</h1><p>Serve un link creato da casa, una volta sola.</p>
<p>Con il Wi-Fi di casa apri l'app, vai in <b>Telefoni</b> e tocca <b>Usa fuori casa</b>.</p>
<form id="f" class="gruppo"><label class="campo">Incolla qui il link<input id="c" autocomplete="off"></label><button class="forte">Collega</button></form>`);
modulo(()=>{if(!R.importa($('c').value))return msg('Questo link non è valido. Creane uno nuovo da casa.');tk=get('tk');ss='';login()})}
function abbina(){if(vista=='abbina')return;if(R)return collega();
mostra('abbina',`<h1>Aggiungi questo dispositivo</h1><p>Trovi il codice in <b>Telefoni</b>, su un dispositivo già aggiunto. Se è il primo, lo mostra il monitor seriale.</p>
<form id="f" class="gruppo"><label class="campo">Codice di 8 cifre<input id="c" inputmode="numeric" maxlength="8" autocomplete="off"></label>
<label class="campo">Nome, per riconoscerlo<input id="n" maxlength="20" placeholder="iPhone di Gio"></label><button class="forte">Aggiungi</button></form>`);
modulo(()=>api('/api/pair?nome='+encodeURIComponent($('n').value),1,{'X-Code':$('c').value.trim()}).then(d=>{tk=d.token;put('tk',tk);login()},fail))}
function login(){if(vista=='login')return;
mostra('login',`<h1>Ciao!</h1><p>Scrivi la password per entrare.</p><form id="f" class="gruppo"><label class="campo">Password<input id="p" type="password" autocomplete="current-password"></label>
<label class="sp"><input type="checkbox" id="vedi">Mostra password</label><button class="forte" id="vai">Entra</button></form>${R?'<button class="testo" id="nl">Usa un nuovo link</button>':''}`);
$('vedi').onchange=e=>{$('p').type=e.target.checked?'text':'password'};if(R)$('nl').onclick=collega;
modulo(async()=>{if(!$('p').value)return msg('Scrivi la password.');$('vai').disabled=true;
try{ss=(await api('/api/login',1,{'X-Password':$('p').value})).session;put('ss',ss);msg('');casa()}
catch(e){fail(e);if($('p')){$('vai').disabled=false;$('p').value='';$('p').focus()}}})}

// Fasce di un giorno [da,a,t2], compresa quella che continua dal giorno prima
function fasce(g){const p=prog[g].slice().sort((a,b)=>a[0]-b[0]);let t=null,da=0;const r=[];
for(let i=1;i<=7&&t===null;i++){const q=prog[(g+7-i)%7];if(q.length)t=q.reduce((a,b)=>b[0]>a[0]?b:a)[1]}
for(const [m,v] of p){if(m>da&&t!==null)r.push([da,m,t]);da=m;t=v}if(t!==null)r.push([da,1440,t]);return r}
function oggi(){if(!prog||s.giorno===undefined)return '';
return `<section class="gruppo"><h2>Programma di oggi</h2><div class="oggi">${fasce(s.giorno).map(([a,b,t])=>`<div style="width:${(b-a)/14.4}%;background:rgba(var(--tinta),${(.06+Math.max(0,t-28)/22*.6).toFixed(2)})">${b-a>=140?gradi(t/2):''}</div>`).join('')}<i style="left:${s.minuto/14.4}%"></i></div><div class="ore"><span>00:00</span><span>ora sono le ${hm(s.minuto)}</span><span>24:00</span></div></section>`}
function frase(){if(!s.ready)return ['Termostato non collegato','Riprovo da solo tra qualche secondo.'];
if(s.modo=='boost')return [s.fino?'Acceso fino alle '+ora(s.fino):'Acceso per 30 minuti','Poi si spegne o segue il programma.'];
if(s.modo=='manuale')return ['Tengo la casa a '+gradi(s.setpoint),s.fino?'Fino alle '+ora(s.fino)+'.':'Finché non cambi tu.'];
if(s.modo=='spento')return ['Riscaldamento spento','Si accende solo sotto i 7°, contro il gelo.'];
if(s.modo=='programma'&&prog&&s.giorno!==undefined){const f=fasce(s.giorno),i=f.findIndex(x=>s.minuto<x[1]),n=f[i+1];
return ['Seguo il programma'+(f[i]?': '+gradi(f[i][2]/2):''),n?'Dalle '+hm(n[0])+' passa a '+gradi(n[2]/2)+'.':'Fino a mezzanotte.']}
return [s.setpoint?'Temperatura scelta: '+gradi(s.setpoint):'Pronto','Decide il termostato.']}
function disegnaCasa(){const [a,b]=frase(),caldo=s.ready&&s.heating;
if(!mostra('casa',`<div class="disco"><span>In casa</span><b>${s.temp?gradi(s.temp):'--'}</b><strong>${!s.ready?'Non collegato':caldo?'Caldaia accesa':'Caldaia spenta'}</strong><span>${s.hum?'Umidità '+Math.round(s.hum)+'%':''}</span></div>
<div class="frase"><h1>${a}</h1><p class="sec">${b}</p></div>
<button class="forte" id="bb">${s.modo=='boost'?'Riparti con 30 minuti':'Accendi per 30 minuti'}</button>
<section class="gruppo"><h2>Scegli la temperatura</h2><div class="fila">${[18,19,20,21].map(t=>{const q=s.modo=='manuale'&&+s.setpoint==t;return `<button data-q="${t}" class="${q?'on':''}" aria-pressed="${q}">${t}°</button>`}).join('')}<button id="bm">Altro</button></div></section>
<div class="fila">${[['programma','Segui programma'],['spento','Spegni']].map(([k,n])=>`<button data-m="${k}" class="${s.modo==k?'on':''}" aria-pressed="${s.modo==k}">${k=='spento'&&s.modo==k?'Spento':n}</button>`).join('')}</div>${oggi()}`))return;
$('bm').onclick=manuale;$('bb').onclick=()=>cmd('mode=boost','Accendo per 30 minuti...');
on('[data-m]',b=>cmd('mode='+b.dataset.m,b.dataset.m=='spento'?'Spengo...':'Passo al programma...'));
on('[data-q]',b=>cmd('mode=manuale&setpoint='+b.dataset.q+'&fino=','Imposto '+b.dataset.q+'°...'))}
const aggiorna=async()=>{if(occupato)return;occupato=true;try{s=await api('/api/state');if(!prog)prog=await api('/api/program');if(vista=='casa')disegnaCasa()}catch(e){fail(e)}finally{occupato=false}};
const cmd=(q,t)=>{msg(t,10000);return api('/api/cmd?'+q,1).then(()=>setTimeout(()=>aggiorna().then(()=>{if($('msg').textContent==t)msg('')}),900),fail)};
async function casa(){if(vista!='casa'){if(s.ready===undefined)mostra('casa','<p class="sec">Mi collego a casa...</p>');else{vista='';disegnaCasa()}}await aggiorna()}

function manuale(){man=Math.min(25,Math.max(7,+s.setpoint>7?+s.setpoint:20));
mostra('man',`<h1>Scegli la temperatura</h1><div class="passo"><button id="giu" aria-label="Mezzo grado in meno">−</button><b id="v" aria-live="polite"></b><button id="su" aria-label="Mezzo grado in più">+</button></div>
<p class="sec" style="text-align:center">Da 7° a 25°</p><section class="gruppo"><h2>Per quanto tempo?</h2><label class="sp"><input type="checkbox" id="sempre" checked>Finché non cambio io</label>
<label class="campo" id="cf" hidden>Fino alle<input type="time" id="fino"></label></section><button class="forte" id="vai">Imposta</button><button class="testo" id="ind">Annulla</button>`);
const d=()=>{$('v').textContent=gradi(man);$('giu').disabled=man<=7;$('su').disabled=man>=25};d();
$('giu').onclick=()=>{man=Math.max(7,man-.5);d()};$('su').onclick=()=>{man=Math.min(25,man+.5);d()};
$('sempre').onchange=()=>{$('cf').hidden=$('sempre').checked};$('ind').onclick=casa;
$('vai').onclick=()=>{const f=$('sempre').checked?'':$('fino').value;if(!$('sempre').checked&&!f)return msg("Scegli l'orario.");
api('/api/cmd?mode=manuale&setpoint='+man+'&fino='+f,1).then(()=>setTimeout(casa,900),fail)}}

async function programmi(){try{prog=await api('/api/program')}catch(e){return fail(e)}if(s.giorno!==undefined&&vista!='prog')giorno=s.giorno;apri(giorno)}
function apri(g){giorno=g;copie=[];cambiato=false;disegno='';bozza=prog[g].map(p=>p.slice()).sort((a,b)=>a[0]-b[0]);disegnaProg()}
function disegnaProg(){const opz=v=>Array.from({length:37},(_,i)=>14+i).map(t=>`<option value="${t}" ${t==v?'selected':''}>${gradi(t/2)}</option>`).join('');
if(!mostra('prog',`<h1>Programma</h1><label class="campo">Giorno<select id="gg">${SETT.map(d=>`<option value="${d}" ${d==giorno?'selected':''}>${GG[d]}</option>`).join('')}</select></label>
<section class="gruppo"><h2>Temperature della giornata</h2>${bozza.map((p,i)=>`<div class="punto"><span>Dalle</span><input type="time" data-o="${i}" value="${hm(p[0])}" aria-label="Orario ${i+1}"><span>a</span><select data-v="${i}" aria-label="Temperatura ${i+1}">${opz(p[1])}</select><button data-x="${i}" aria-label="Togli orario ${i+1}">×</button></div>`).join('')||'<p class="sec">Nessun orario: continua la temperatura del giorno prima.</p>'}
<button id="piu" ${bozza.length>=6?'disabled':''}>Aggiungi un orario</button></section>
<section class="gruppo"><h2>Copia anche su</h2><div class="fila">${SETT.filter(d=>d!=giorno).map(d=>`<button data-c="${d}" class="${copie.includes(d)?'on':''}" aria-pressed="${copie.includes(d)}" aria-label="${GG[d]}">${GG[d].slice(0,3)}</button>`).join('')}</div></section>
<button class="forte" id="vai">Salva ${copie.length?(copie.length+1)+' giorni':GG[giorno].toLowerCase()}</button>`))return;
$('gg').onchange=e=>{if(cambiato&&!confirm('Non hai salvato le modifiche. Cambiare giorno lo stesso?')){e.target.value=giorno;return}apri(+e.target.value)};
on('[data-c]',b=>{const d=+b.dataset.c;copie=copie.includes(d)?copie.filter(x=>x!=d):[...copie,d];disegnaProg()});
document.querySelectorAll('[data-o]').forEach(e=>e.onchange=()=>{if(!e.value)return;const [h,m]=e.value.split(':').map(Number);bozza[e.dataset.o][0]=h*60+m;cambiato=true});
document.querySelectorAll('[data-v]').forEach(e=>e.onchange=()=>{bozza[e.dataset.v][1]=+e.value;cambiato=true});
on('[data-x]',b=>{bozza.splice(+b.dataset.x,1);cambiato=true;disegnaProg()});
$('piu').onclick=()=>{const u=bozza[bozza.length-1];bozza.push([u?Math.min(1439,u[0]+60):420,40]);cambiato=true;disegnaProg()};
$('vai').onclick=()=>{const p=bozza.slice().sort((a,b)=>a[0]-b[0]);if(p.some((x,i)=>i&&x[0]==p[i-1][0]))return msg('Ci sono due orari uguali: cambiane uno.');
api('/api/program?giorni='+[giorno,...copie].join('')+'&punti='+p.map(x=>x.join(':')).join(','),1).then(async()=>{prog=await api('/api/program');apri(giorno);msg('Programma salvato')}).catch(fail)}}

async function dispositivi(){let l;try{l=await api('/api/devices')}catch(e){return fail(e)}disegno='';
mostra('disp',`<h1>Telefoni e computer</h1><p class="sec">Solo questi possono comandare il riscaldamento.</p><div class="gruppo">${l.map(d=>`<div class="voce"><span><b>${d.nome}</b>${d.io?'<br><span class="sec">Quello che stai usando</span>':''}</span><button data-r="${d.id}" aria-label="Rimuovi ${d.nome}">Rimuovi</button></div>`).join('')}</div>
<div id="cod" class="gruppo"></div>${R?'<p class="sec">Per aggiungerne altri usa l\'app dal Wi-Fi di casa.</p>':'<button class="forte" id="fuori">Usa fuori casa</button><button id="add">Aggiungi un dispositivo in casa</button>'}<button class="testo" id="esci">Esci</button>`);
$('esci').onclick=()=>{ss='';put('ss','');login()};
on('[data-r]',b=>confirm('Rimuovere questo dispositivo? Non potrà più comandare il riscaldamento.')&&api('/api/devices/remove?id='+b.dataset.r,1).then(dispositivi).catch(fail));
if(R)return;
$('add').onclick=()=>api('/api/devices/add',1).then(d=>{$('cod').innerHTML=`<h2>Scrivi questo codice sul nuovo dispositivo</h2><p class="codice">${d.codice}</p><p class="sec">Vale 5 minuti e una volta sola.</p>`},fail);
$('fuori').onclick=()=>api('/api/devices/remote?nome=Fuori%20casa',1).then(d=>{const u=d.url+'#'+btoa(JSON.stringify(d.dati)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
$('cod').innerHTML=`<h2>Link per fuori casa</h2><a id="lk" class="link" target="_blank" rel="noreferrer">Apri su questo telefono</a><label class="campo">Oppure copialo sull'altro telefono<input id="lt" readonly></label><p class="sec">È come una chiave di casa: non condividerlo. Ne serve uno per ogni telefono.</p>`;
$('lk').href=u;$('lt').value=u;$('lt').onfocus=e=>e.target.select();$('fuori').disabled=true},fail)}
on('[data-n]',b=>({casa,prog:programmi,disp:dispositivi})[b.dataset.n]());
setInterval(()=>vista=='casa'&&!document.hidden&&aggiorna(),5000);
document.addEventListener('visibilitychange',()=>vista=='casa'&&!document.hidden&&aggiorna());
!tk?abbina():!ss?login():casa();
