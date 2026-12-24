/* Notificarea despre cookie-uri și stocare. Site-ul NU folosește cookie-uri de reclamă sau urmărire:
   în browser rămân doar date strict necesare (cont, limbă, ciorne), deci nu e nevoie de consimțământ.
   Notificarea doar informează, o singură dată; „Am înțeles” o ascunde pe toate paginile. */
(function () {
  'use strict';
  var KEY = 'aman.notice';
  try { if (localStorage.getItem(KEY) === '1') return; } catch (e) { /* fără acces la stocare: o arătăm, dar nu o putem ține minte */ }
  var d = document, en = false;
  try { en = (d.documentElement.lang === 'en') || localStorage.getItem('lang') === 'en'; } catch (e) {}
  var cam = !!d.getElementById('shutter');           // pe pagina camerei, sus (jos sunt butoanele)
  var bar = d.querySelector('.tabbar');              // pe Acasă, deasupra barei de jos de pe telefon
  var st = d.createElement('style');
  st.textContent = '.ck{position:fixed;left:12px;right:12px;z-index:60;max-width:560px;margin:0 auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap;' +
    'padding:10px 12px 10px 16px;border-radius:2px;background:#141310;color:#f4f1ea;font:400 13px/1.4 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;' +
    'box-shadow:0 10px 30px rgba(0,0,0,.25);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}' +
    '.ck p{margin:0;flex:1 1 220px;color:#f4f1ea;font-size:13px}.ck a{color:#f4f1ea;text-decoration:underline;text-underline-offset:2px;touch-action:manipulation}' +
    '.ck button{flex:none;border:0;border-radius:2px;background:#f4f1ea;color:#141310;font-weight:600;font-size:13px;font-family:inherit;padding:8px 14px;cursor:pointer;touch-action:manipulation}' +
    '.ck{bottom:calc(16px + env(safe-area-inset-bottom))}' +
    (bar ? '@media(max-width:700px){.ck.inflow{position:relative;left:auto;right:auto;bottom:auto;margin:10px 12px 0;max-width:none;box-shadow:none}}' : '') +
    (cam ? '.ck{bottom:auto;top:calc(64px + env(safe-area-inset-top))}' : '');
  d.head.appendChild(st);
  var box = d.createElement('div');
  box.className = 'ck'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', en ? 'Cookies' : 'Cookie-uri');
  box.innerHTML = '<p>' + (en
    ? 'This site uses only necessary browser storage (account, language, drafts). No advertising or tracking cookies. <a href="/confidentialitate.html#cookie">Details</a>'
    : 'Site-ul folosește doar stocare necesară în browser (cont, limbă, ciorne). Fără cookie-uri de reclamă sau urmărire. <a href="/confidentialitate.html#cookie">Detalii</a>') +
    '</p><button type="button">' + (en ? 'Got it' : 'Am înțeles') + '</button>';
  box.querySelector('button').addEventListener('click', function () { try { localStorage.setItem(KEY, '1'); } catch (e) {} box.remove(); });
  // în editor, deasupra barei Înapoi / Continuă (o măsurăm, pentru că are înălțimi diferite pe telefon și calculator)
  function lift() {
    var nx = d.getElementById('next'); if (!nx || cam) return;
    var bar = nx.parentNode.getBoundingClientRect(); if (!bar.height) return;
    var off = Math.max(16, Math.round(window.innerHeight - bar.top + 10));
    box.style.bottom = 'calc(' + off + 'px + env(safe-area-inset-bottom) * 0)';
  }
  // pe telefon, pe pagina principală, stă în pagină sub antet: împinge conținutul în jos, nu acoperă nimic
  function show() {
    var nav = d.querySelector('.nav');
    if (bar && nav && window.matchMedia('(max-width:700px)').matches) { box.className = 'ck inflow'; nav.insertAdjacentElement('afterend', box); return; }
    d.body.appendChild(box); lift(); window.addEventListener('resize', lift);
  }
  if (d.body) show(); else d.addEventListener('DOMContentLoaded', show);
})();
