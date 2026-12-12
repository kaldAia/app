// Trasporto per l'uso da fuori casa: MQTT 3.1.1 su WebSocket cifrato (wss), messaggi AES-256-GCM.
// Formato e chiavi: vedi remoto.h nel firmware.
'use strict';
(() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const unisci = (...p) => { const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of p) { r.set(x, o); o += x.length; } return r; };
  const str = t => { const b = enc.encode(t); return unisci([b.length >> 8, b.length & 255], b); };
  const pacchetto = (tipo, corpo) => { const l = []; let n = corpo.length; do { let b = n & 127; n >>= 7; l.push(n ? b | 128 : b); } while (n); return unisci([tipo], l, corpo); };

  // Broker ammessi e porta WebSocket cifrata di ciascuno
  const porta = h => /^[a-z0-9.-]+\.hivemq\.cloud$/.test(h) ? 8884 : /^[a-z0-9.-]+\.emqxsl\.com$/.test(h) ? 8084 : 0;

  const cid = hex(8), attese = new Map();
  let ws = null, pronta = null, chiavi = null, scarto = 0, ultimoTs = 0;

  function leggi() { try { return JSON.parse(localStorage.getItem('rc') || 'null'); } catch (e) { return null; } }

  // Link generato dall'app locale: indirizzo#dati. La parte dopo # non viene mai inviata al sito
  function importa(testo) {
    try {
      const b = testo.trim().split('#').pop().replace(/-/g, '+').replace(/_/g, '/');
      const d = JSON.parse(atob(b));
      if (!porta(d.h) || !/^[0-9a-f]{64}$/.test(d.k) || typeof d.u != 'string' || typeof d.p != 'string') return false;
      if (localStorage.getItem('tk') && localStorage.getItem('tk') != d.k && !confirm('Sostituire il collegamento gia\' presente? Conferma solo se il link viene dalla tua app di casa.')) return false;
      localStorage.setItem('rc', JSON.stringify({ h: d.h, u: d.u, p: d.p }));
      localStorage.setItem('tk', d.k);
      sessionStorage.removeItem('ss');
      localStorage.removeItem('ss');
      chiudi();
      chiavi = null;
      return true;
    } catch (e) { return false; }
  }

  async function prepara(tk) {
    if (chiavi && chiavi.tk == tk) return chiavi;
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(tk)));
    const k = async (verso, uso) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', unisci(h, enc.encode(verso))), 'AES-GCM', false, [uso]);
    return chiavi = { tk, su: await k('app>termo', 'encrypt'), giu: await k('termo>app', 'decrypt') };
  }

  function chiudi() { const w = ws; ws = null; pronta = null; if (w) { w.onclose = null; w.close(); } }

  function connetti() {
    if (pronta && ws && ws.readyState <= 1) return pronta;
    const c = leggi();
    if (!c) return Promise.reject(Error('Collegamento mancante'));
    const w = ws = new WebSocket(`wss://${c.h}:${porta(c.h)}/mqtt`, 'mqtt');
    w.binaryType = 'arraybuffer';
    return pronta = new Promise((ok, no) => {
      let resto = new Uint8Array(0), ping = 0;
      const fine = t => { clearTimeout(limite); clearInterval(ping); if (ws == w) { ws = null; pronta = null; } no(Error(t)); w.onclose = null; w.close(); };
      const limite = setTimeout(() => fine('Collegamento a Internet non riuscito'), 10000);
      w.onclose = () => fine('Collegamento a Internet non riuscito');
      w.onopen = () => w.send(pacchetto(0x10, unisci(str('MQTT'), [4, 0xC2, 0, 60], str('app-' + cid), str(c.u), str(c.p))));
      w.onmessage = e => {
        resto = unisci(resto, new Uint8Array(e.data));
        for (;;) {
          let n = 0, i = 1, m = 1, b;
          do { if (i >= resto.length) return; b = resto[i++]; n += (b & 127) * m; m *= 128; } while (b & 128 && i < 5);
          if (resto.length < i + n) return;
          const tipo = resto[0] >> 4, corpo = resto.slice(i, i + n);
          resto = resto.slice(i + n);
          if (tipo == 2) {
            if (corpo[1]) return fine('Credenziali del collegamento rifiutate');
            w.send(pacchetto(0x82, unisci([0, 1], str('termo/res/' + cid), [0])));
          } else if (tipo == 9) {
            if (corpo[2] == 128) return fine('Collegamento non autorizzato');
            clearTimeout(limite);
            ping = setInterval(() => w.readyState == 1 && w.send(new Uint8Array([0xC0, 0])), 30000);
            ok(w);
          } else if (tipo == 3) ricevi(corpo.slice(2 + corpo[0] * 256 + corpo[1]));
        }
      };
    });
  }

  async function ricevi(b) {
    try {
      const t = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: enc.encode(cid) }, chiavi.giu, b.slice(12)));
      const i = t.indexOf('\n'), j = t.indexOf('\n', i + 1), a = attese.get(t.slice(0, i));
      if (a) a({ status: +t.slice(i + 1, j), d: JSON.parse(t.slice(j + 1)) });
    } catch (e) { /* messaggio non valido: ignorato */ }
  }

  async function invia(k, metodo, u, ss, pw) {
    const w = await connetti(), id = hex(8), iv = crypto.getRandomValues(new Uint8Array(12));
    const ts = ultimoTs = Math.max(Date.now() + scarto, ultimoTs + 1);
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(cid) }, k.su, enc.encode([id, ts, metodo, u, ss, pw].join('\n'))));
    return new Promise((ok, no) => {
      const limite = setTimeout(() => { attese.delete(id); if (ws == w) chiudi(); no(Error('La scheda non risponde: e\' spenta, senza Internet, oppure questo accesso e\' stato rimosso')); }, 10000);
      attese.set(id, r => { clearTimeout(limite); attese.delete(id); ok(r); });
      w.send(pacchetto(0x30, unisci(str('termo/req/' + cid), iv, c)));
    });
  }

  async function manda(tk, u, post, ss, pw) {
    const k = await prepara(tk), metodo = post ? 'POST' : 'GET';
    let r = await invia(k, metodo, u, ss, pw);
    if (r.status == 425) { scarto = r.d.ora - Date.now(); ultimoTs = 0; r = await invia(k, metodo, u, ss, pw); }
    return r;
  }

  window.remoto = { manda, importa };
  if (location.hash.length > 1) { importa(location.hash); history.replaceState(null, '', location.pathname); }
})();
