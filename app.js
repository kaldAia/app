const $=id=>document.getElementById(id),GG=['Domenica','Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato'],SETT=[1,2,3,4,5,6,0];
let vista='',disegno='',s={},prog=null,ed=null,cambiato=false,man=20,timer=0,occupato=false;
// ss (accesso con password) resta nel dispositivo solo se si sceglie "Resta collegato"
const get=k=>{try{return localStorage.getItem(k)||(k=='ss'&&sessionStorage.getItem(k))||''}catch(e){return ''}};
const put=(k,v,breve)=>{try{if(k=='ss'){localStorage.removeItem(k);sessionStorage.removeItem(k);if(!v)return}(breve?sessionStorage:localStorage).setItem(k,v)}catch(e){}};
let tk=get('tk'),ss=get('ss');
const R=window.remoto; // presente solo nella pagina per fuori casa: usa MQTT al posto della rete locale
async function api(u,post,extra){let r,d;
if(R){r=await R.manda(tk,u,post,ss,(extra||{})['X-Password']||'');d=r.d}
else{try{r=await fetch(u,{method:post?'POST':'GET',headers:{'X-Token':tk,'X-Session':ss,...extra}});d=await r.json()}catch(e){throw Error('Non riesco a raggiungere la scheda. Sei collegato al Wi-Fi di casa?')}}
if(r.status!=200){if(r.status==401&&!u.startsWith('/api/login')){ss='';put('ss','');login()}
if(r.status==403&&!u.startsWith('/api/pair')){tk='';put('tk','');abbina()}throw Error(d.error)}return d}
const msg=(t,dura)=>{clearTimeout(timer);$('msg').textContent=t||'';if(t)timer=setTimeout(()=>$('msg').textContent='',dura||5000)};
const fail=e=>msg(e.message,8000);
const gradi=t=>(+t).toFixed(1).replace('.',',').replace(',0','')+'°',hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const ora=t=>new Date(t*1000).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});
// Ridisegna solo se qualcosa e' cambiato, cosi' non si perdono tocchi e focus
function mostra(v,html){const nuova=v!=vista;vista=v;$('nav').hidden=v=='login'||v=='abbina';
document.querySelectorAll('[data-n]').forEach(b=>{b.dataset.n==({man:'casa',ed:'prog',disp2:'disp',link:'disp'}[v]||v)?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});
document.body.classList.toggle('acceso',v=='casa'&&!!s.ready&&!!s.heating);
if(!nuova&&html==disegno)return false;disegno=html;$('m').innerHTML=html;if(nuova)scrollTo(0,0);return true}
function on(sel,f){document.querySelectorAll(sel).forEach(b=>b.onclick=()=>f(b))}
function modulo(f){$('f').onsubmit=e=>{e.preventDefault();f()}}

function collega(){vista='';mostra('abbina',`<h1>Collega questo telefono</h1><p>Serve un link creato da casa, una volta sola.</p>
<p>Con il Wi-Fi di casa apri <b>192.168.1.139</b> da un dispositivo già aggiunto, vai in <b>Telefoni</b> e tocca <b>Aggiungi con un link</b>.</p>
<form id="f" class="gruppo"><label class="campo">Incolla qui il link<input id="c" autocomplete="off"></label><button class="forte">Collega</button></form>`);
modulo(()=>{if(!R.importa($('c').value))return msg('Questo link non è valido. Creane uno nuovo da casa.');tk=get('tk');ss='';login()})}
function abbina(){if(vista=='abbina')return;if(R)return collega();
mostra('abbina',`<h1>Aggiungi questo dispositivo</h1><p>Trovi il codice in <b>Telefoni</b>, su un dispositivo già aggiunto. Se è il primo, lo mostra il monitor seriale.</p>
<form id="f" class="gruppo"><label class="campo">Codice di 8 cifre<input id="c" inputmode="numeric" maxlength="8" autocomplete="off"></label>
<label class="campo">Nome, per riconoscerlo<input id="n" maxlength="20" placeholder="iPhone di Gio"></label><button class="forte">Aggiungi</button></form>`);
modulo(()=>api('/api/pair?nome='+encodeURIComponent($('n').value),1,{'X-Code':$('c').value.trim()}).then(d=>{tk=d.token;put('tk',tk);login()},fail))}
function login(){if(vista=='login')return;
mostra('login',`<h1>Ciao!</h1><p>Scrivi la password per entrare.</p><form id="f" class="gruppo"><label class="campo">Password<input id="p" type="password" autocomplete="current-password"></label>
<label class="sp"><input type="checkbox" id="vedi">Mostra password</label>
<label class="sp"><input type="checkbox" id="resta" checked>Resta collegato su questo dispositivo</label><button class="forte" id="vai">Entra</button></form>${R?'<button class="testo" id="nl">Usa un nuovo link</button>':''}`);
$('vedi').onchange=e=>{$('p').type=e.target.checked?'text':'password'};if(R)$('nl').onclick=collega;
modulo(async()=>{if(!$('p').value)return msg('Scrivi la password.');$('vai').disabled=true;
const resta=$('resta').checked;
try{ss=(await api('/api/login?ricorda='+(resta?1:0),1,{'X-Password':$('p').value})).session;put('ss',ss,!resta);msg('');casa()}
catch(e){fail(e);if($('p')){$('vai').disabled=false;$('p').value='';$('p').focus()}}})}

// Fasce di un giorno [da,a,t2], compresa quella che continua dal giorno prima
function fasce(g){const p=prog[g].slice().sort((a,b)=>a[0]-b[0]);let t=null,da=0;const r=[];
for(let i=1;i<=7&&t===null;i++){const q=prog[(g+7-i)%7];if(q.length)t=q.reduce((a,b)=>b[0]>a[0]?b:a)[1]}
for(const [m,v] of p){if(m>da&&t!==null)r.push([da,m,t]);da=m;t=v}if(t!==null)r.push([da,1440,t]);return r}
const striscia=(f,adesso)=>`<div class="oggi">${f.map(([a,b,t])=>`<div style="width:${(b-a)/14.4}%;background:rgba(var(--tinta),${(.06+Math.max(0,t-28)/22*.6).toFixed(2)})">${b-a>=140?gradi(t/2):''}</div>`).join('')}${adesso===undefined?'':`<i style="left:${adesso/14.4}%"></i>`}</div>`;
function oggi(){if(!prog||s.giorno===undefined)return '';
return `<section class="gruppo"><h2>Programma di oggi</h2>${striscia(fasce(s.giorno),s.minuto)}<div class="ore"><span>00:00</span><span>ora sono le ${hm(s.minuto)}</span><span>24:00</span></div></section>`}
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

// Il programma come lo pensa chi lo usa: una temperatura di base e le fasce in cui si vuole piu' caldo.
// La scheda lo salva come elenco di cambi [minuto,mezzi gradi]: leggi() e cambi() passano da una forma all'altra
function leggi(g){const f=[];for(const x of fasce(g)){const u=f[f.length-1];u&&u[2]==x[2]?u[1]=x[1]:f.push(x.slice())}
const base=f.length?Math.min(...f.map(x=>x[2])):32;return {base,calde:f.filter(x=>x[2]!=base).map(([da,a,t])=>({da,a,t}))}}
function cambi(b){const c=b.calde.slice().sort((x,y)=>x.da-y.da),p=[];if(!c.length||c[0].da>0)p.push([0,b.base]);
c.forEach((x,i)=>{p.push([x.da,x.t]);if(x.a<1440&&!(c[i+1]&&c[i+1].da==x.a))p.push([x.a,b.base])});return p}
const segmenti=b=>{const p=cambi(b);return p.map((x,i)=>[x[0],i+1<p.length?p[i+1][0]:1440,x[1]]).filter(x=>x[1]>x[0])};
function nomi(l){const k=SETT.filter(d=>l.includes(d)),q=k.join('');return q=='1234560'?'Tutti i giorni':q=='12345'?'Dal lunedì al venerdì':q=='123456'?'Dal lunedì al sabato':q=='60'?'Sabato e domenica':
k.length>1?k.slice(0,-1).map((d,i)=>i?GG[d].toLowerCase():GG[d]).join(', ')+' e '+GG[k[k.length-1]].toLowerCase():k.length?GG[k[0]]:'Nessun giorno'}
async function programmi(){try{prog=await api('/api/program')}catch(e){return fail(e)}
const gr=new Map();for(const d of SETT){const k=JSON.stringify(leggi(d));gr.has(k)?gr.get(k).push(d):gr.set(k,[d])}const l=[...gr.values()];
disegno='';mostra('prog',`<h1>Programma</h1>${s.modo=='programma'?'<p class="sec">È attivo: la casa si scalda da sola a questi orari.</p>':'<div class="scheda"><p>Adesso il programma non è attivo.</p><button id="att">Segui il programma</button></div>'}
${l.map((g,i)=>{const b=leggi(g[0]);return `<section class="scheda"><div class="testa"><h2>${nomi(g)}</h2><button data-e="${i}" aria-label="Modifica ${nomi(g)}">Modifica</button></div>${striscia(segmenti(b))}
<ul>${b.calde.map(x=>`<li><b>${gradi(x.t/2)}</b><span>dalle ${hm(x.da)} ${x.a==1440?'a mezzanotte':'alle '+hm(x.a)}</span></li>`).join('')}<li class="sec"><b>${gradi(b.base/2)}</b><span>${b.calde.length?'nelle altre ore':'tutto il giorno'}</span></li></ul></section>`}).join('')}
<button id="nuovo">Cambia solo alcuni giorni</button>`);
if($('att'))$('att').onclick=()=>api('/api/cmd?mode=programma',1).then(()=>{s.modo='programma';msg('Ora seguo il programma');programmi()},fail);
on('[data-e]',b=>modifica(l[b.dataset.e],l[b.dataset.e][0]));$('nuovo').onclick=()=>modifica([],l[0][0])}
function modifica(giorni,da){ed={giorni:giorni.slice(),...leggi(da)};cambiato=false;disegno='';disegnaEd()}
function disegnaEd(){const grado=(k,t,n)=>`<div class="grado"><button data-g="${k}" data-d="-1" aria-label="${n}: mezzo grado in meno">−</button><b id="t${k}">${gradi(t/2)}</b><button data-g="${k}" data-d="1" aria-label="${n}: mezzo grado in più">+</button></div>`;
if(!mostra('ed',`<h1>Modifica programma</h1><section class="gruppo"><h2>In quali giorni?</h2><div class="giorni">${SETT.map(d=>`<button data-c="${d}" class="${ed.giorni.includes(d)?'on':''}" aria-pressed="${ed.giorni.includes(d)}" aria-label="${GG[d]}">${GG[d].slice(0,3)}</button>`).join('')}</div></section>
<section class="gruppo"><h2>Quando vuoi più caldo?</h2>${ed.calde.map((x,i)=>`<div class="scheda"><div class="due"><label class="campo">Dalle<input type="time" data-o="${i}" data-k="da" value="${hm(x.da)}"></label><label class="campo">Alle<input type="time" data-o="${i}" data-k="a" value="${hm(x.a%1440)}"></label></div>
${grado(i,x.t,'Fascia '+(i+1))}<button class="testo" data-x="${i}">Togli questa fascia</button></div>`).join('')||'<p class="sec">Nessuna fascia: stessa temperatura tutto il giorno.</p>'}
${ed.calde.length<4?'<button id="piu">Aggiungi una fascia</button>':''}</section>
<section class="gruppo"><h2>E nelle altre ore?</h2><div class="scheda">${grado('b',ed.base,'Altre ore')}</div></section>
<section class="gruppo"><h2>La giornata sarà così</h2><div id="ant"></div><div class="ore"><span>00:00</span><span>12:00</span><span>24:00</span></div></section>
<button class="forte" id="vai">Salva</button><button class="testo" id="ind">Annulla</button>`))return;
const ant=()=>{$('ant').innerHTML=errore()?'<p class="sec">'+errore()+'</p>':striscia(segmenti(ed))};ant();
on('[data-c]',b=>{const d=+b.dataset.c;ed.giorni=ed.giorni.includes(d)?ed.giorni.filter(x=>x!=d):[...ed.giorni,d];cambiato=true;disegnaEd()});
document.querySelectorAll('[data-o]').forEach(e=>e.onchange=()=>{if(!e.value)return;const [h,m]=e.value.split(':').map(Number),v=h*60+m,x=ed.calde[e.dataset.o];x[e.dataset.k]=e.dataset.k=='a'&&!v?1440:v;cambiato=true;ant()});
on('[data-g]',b=>{const k=b.dataset.g,x=k=='b'?null:ed.calde[k],t=Math.min(50,Math.max(14,(x?x.t:ed.base)+ +b.dataset.d));x?x.t=t:ed.base=t;$('t'+k).textContent=gradi(t/2);cambiato=true;ant()});
on('[data-x]',b=>{ed.calde.splice(+b.dataset.x,1);cambiato=true;disegnaEd()});
if($('piu'))$('piu').onclick=()=>{const l=[[420,540],[720,840],[1080,1320],[900,1020]].find(([a,b])=>ed.calde.every(x=>x.a<=a||x.da>=b))||[420,540];ed.calde.push({da:l[0],a:l[1],t:Math.min(50,Math.max(40,ed.base+2))});ed.calde.sort((a,b)=>a.da-b.da);cambiato=true;disegnaEd()};
$('ind').onclick=programmi;
$('vai').onclick=()=>{if(!ed.giorni.length)return msg('Scegli almeno un giorno.');const e=errore();if(e)return msg(e);$('vai').disabled=true;
api('/api/program?giorni='+ed.giorni.join('')+'&punti='+cambi(ed).map(x=>x.join(':')).join(','),1).then(()=>{msg('Programma salvato');cambiato=false;return programmi()}).catch(x=>{fail(x);if($('vai'))$('vai').disabled=false})}}
function errore(){const c=ed.calde.slice().sort((a,b)=>a.da-b.da);for(let i=0;i<c.length;i++){const x=c[i];
if(x.a<=x.da)return "L'orario di fine deve venire dopo quello di inizio. Per superare la mezzanotte usa due fasce.";
if(i&&x.da<c[i-1].a)return 'Due fasce si sovrappongono: cambia gli orari.';
if(x.t<=ed.base)return 'Le fasce devono essere più calde delle altre ore.'}return ''}

// La scheda accetta solo lettere senza accento, numeri e spazi
const pulisci=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9 ]/g,' ').replace(/ +/g,' ').trim().slice(0,20);
async function dispositivi(){let l;try{l=await api('/api/devices')}catch(e){return fail(e)}disegno='';
mostra('disp',`<h1>Telefoni e computer</h1><p class="sec">Solo questi possono comandare il riscaldamento.</p><div class="gruppo">${l.map((d,i)=>`<div class="voce"><span><b>${d.nome}</b>${d.io?'<br><span class="sec">Quello che stai usando</span>':''}</span><button data-r="${i}" aria-label="Modifica ${d.nome}">Modifica</button></div>`).join('')}</div>
${R?'<p class="sec">Per aggiungerne altri apri l\'app dal Wi-Fi di casa, all\'indirizzo 192.168.1.139.</p>':l.length>=5?'<p class="sec">Hai raggiunto il massimo di 5: per aggiungerne uno, prima rimuovine un altro.</p>':'<button class="forte" id="fuori">Aggiungi con un link</button><button id="add">Aggiungi con un codice, solo in casa</button><div id="cod"></div>'}<button class="testo" id="esci">Esci da questo dispositivo</button>`);
$('esci').onclick=()=>api('/api/logout',1).catch(()=>{}).then(()=>{ss='';put('ss','');login()});
on('[data-r]',b=>dettaglio(l[b.dataset.r]));
if(!$('add'))return;
$('add').onclick=()=>api('/api/devices/add',1).then(d=>{$('cod').innerHTML=`<div class="scheda"><h2>Scrivi questo codice sul nuovo dispositivo</h2><p class="codice">${d.codice}</p><p class="sec">Vale 5 minuti e una volta sola.</p></div>`},fail);
$('fuori').onclick=nuovoLink}
function dettaglio(d){mostra('disp2',`<h1>${d.nome}</h1><form id="f" class="gruppo"><label class="campo">Nome<input id="n" maxlength="20" value="${d.nome}" autocomplete="off"></label><button class="forte">Salva il nome</button></form>
<button class="rosso" id="via">Rimuovi questo dispositivo</button><button class="testo" id="ind">Indietro</button>`);
$('ind').onclick=dispositivi;
modulo(()=>{const n=pulisci($('n').value);if(!n)return msg('Scrivi un nome.');api('/api/devices/name?id='+d.id+'&nome='+encodeURIComponent(n),1).then(()=>{msg('Nome salvato');return dispositivi()}).catch(fail)});
$('via').onclick=()=>confirm((d.io?'È il dispositivo che stai usando: dovrai aggiungerlo di nuovo da casa. ':'')+'Rimuovere '+d.nome+'?')&&api('/api/devices/remove?id='+d.id,1).then(dispositivi).catch(fail)}
function nuovoLink(){mostra('link',`<h1>Aggiungi con un link</h1><p>Il link funziona ovunque, in casa e fuori. Ne serve uno per ogni telefono.</p>
<form id="f" class="gruppo"><label class="campo">Di chi è il telefono?<input id="n" maxlength="20" placeholder="iPhone di Anna" autocomplete="off"></label><button class="forte" id="vai">Crea il link</button></form><button class="testo" id="ind">Annulla</button>`);
$('ind').onclick=dispositivi;
modulo(()=>{const n=pulisci($('n').value);if(!n)return msg('Scrivi un nome, così lo riconosci nella lista.');$('vai').disabled=true;
api('/api/devices/remote?nome='+encodeURIComponent(n),1).then(d=>{const u=d.url+'#'+btoa(JSON.stringify(d.dati)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
mostra('link',`<h1>Link per ${n}</h1><a id="lk" class="link" target="_blank" rel="noreferrer">Apri su questo telefono</a><label class="campo">Oppure copialo sull'altro telefono<input id="lt" readonly></label><button id="cp">Copia il link</button>
<p class="sec">È come una chiave di casa: dallo solo a ${n}, e la password a voce. Quando chiudi questa pagina non potrai più rivederlo.</p><button class="testo" id="ind">Fatto</button>`);
$('lk').href=u;$('lt').value=u;$('ind').onclick=dispositivi;
$('cp').onclick=()=>{$('lt').focus();$('lt').setSelectionRange(0,u.length);msg(document.execCommand('copy')?'Link copiato':'Tieni premuto sul link per copiarlo')}}).catch(e=>{fail(e);if($('vai'))$('vai').disabled=false})})}
on('[data-n]',b=>(vista!='ed'||!cambiato||confirm('Non hai salvato le modifiche. Uscire lo stesso?'))&&({casa,prog:programmi,disp:dispositivi})[b.dataset.n]());
setInterval(()=>vista=='casa'&&!document.hidden&&aggiorna(),5000);
document.addEventListener('visibilitychange',()=>vista=='casa'&&!document.hidden&&aggiorna());
!tk?abbina():!ss?login():casa();
