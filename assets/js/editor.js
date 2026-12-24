/* Editorul de site-uri. Textele se salvează local în browser; după logare, ciorna se salvează și în cont
   (cu poze). La final, clientul cere site-ul: primește un cod și o conversație pe site, plătește,
   iar după ce marchezi comanda „Plătită” în panou, apare butonul de descărcare (ZIP). */
(function () {
  'use strict';
  var d = document, ST = window.SiteTemplates;
  var LOCAL = 'aman.editor.v1', SESSION = 'aman.session';
  var PRICE = { ro: '149 lei', en: '€29' };
  var SWATCHES = ['#c8a24a', '#8a5a3b', '#c56b8a', '#2b59ff', '#1a7f37', '#d9480f', '#6741d9', '#111111'];

  var S = { id: null, template: 'barber', data: ST.starter('barber'), assets: {}, order: null, own: true, step: 0 };
  var cfg = null, session = null, saveTimer = 0, pvTimer = 0, dirty = false;

  var $ = function (id) { return d.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function T() { return ST.TEMPLATES[S.template]; }
  // Textele sunt încă cele de exemplu? (culorile, fontul și aranjarea nu contează)
  // Ce a scris clientul rămâne; textele de exemplu ale șablonului vechi se înlocuiesc cu ale celui nou.
  function useTpl(k) {
    var oldS = ST.starter(S.template), newS = ST.starter(k);
    Object.keys(newS).forEach(function (x) { if (JSON.stringify(S.data[x]) === JSON.stringify(oldS[x])) S.data[x] = newS[x]; });
    S.template = k;
  }
  function pristine() {
    var LOOK = ['accent', 'theme', 'font', 'corners', 'layout', 'logo', 'hero', 'gallery'];
    var strip = function (o) { var c = Object.assign({}, o); LOOK.forEach(function (k) { delete c[k]; }); return JSON.stringify(c); };
    return strip(S.data) === strip(ST.starter(S.template));
  }
  // Site plătit = înghețat (descărcarea e exact versiunea plătită). Admin = doar vizualizare.
  function locked() { return !!(S.order && S.order.unlocked); }
  function editable() { return S.own && !locked(); }
  function steps() { return ['Șablon', 'Identitate', 'Poze', T().itemsLabel, 'Contact', 'Extra', 'Gata']; }
  var LAST = 6;

  // ---------- cont ----------
  async function token() {
    session = lsGet(SESSION);
    if (!session || !cfg || !cfg.auth) return null;
    if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
    var r = await fetch(cfg.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }) });
    if (!r.ok) { session = null; return null; }
    var j = await r.json();
    session.access_token = j.access_token; session.refresh_token = j.refresh_token;
    session.expires_at = j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600);
    lsSet(SESSION, session);
    return session.access_token;
  }
  function goLogin() {
    ssSet('aman.return', '/editor.html' + (S.id ? '?id=' + S.id : ''));
    ssSet('aman.autologin', '1');
    location.href = '/#cont';
  }
  async function api(method, path, body) {
    var tk = await token(); if (!tk) return { status: 401, json: {} };
    var r = await fetch(path, { method: method, headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, ok: r.ok, json: await r.json().catch(function () { return {}; }) };
  }

  // ---------- salvare ----------
  function status(t) { $('saved').textContent = t || ''; }
  function changed() {
    if (!editable()) return;
    dirty = true;
    lsSet(LOCAL, { id: S.id, template: S.template, data: S.data });
    preview();
    status(session ? 'Se salvează…' : 'Salvat pe acest dispozitiv');
    clearTimeout(saveTimer);
    // Logat: ciorna intră în cont de la prima modificare (locația, textele etc. rămân și pe alt dispozitiv).
    if (session) saveTimer = setTimeout(function () { save(!S.id && !noAuto, true); }, S.id ? 1200 : 1800);
  }
  var noAuto = false;
  async function save(create, auto) {
    if (!editable()) return false;
    if (!(await token())) { status('Salvat pe acest dispozitiv'); return false; }
    if (!S.id && !create) return false;
    var r = await api('POST', '/api/sites', { action: 'save', id: S.id || undefined, template: S.template, data: S.data });
    if (!r.ok) {
      if (auto && !S.id) { noAuto = true; status('Salvat pe acest dispozitiv · ' + (r.json.error || 'nu s-a putut salva în cont')); return false; }
      status(''); flash(r.json.error || 'Nu s-a putut salva.'); return false;
    }
    // serverul a citit linkul scurt de Google Maps: luăm linkul complet și pinul exact
    var lc = r.json.loc;
    if (lc && (lc.geo !== (S.data.geo || '') || lc.mapsUrl !== (S.data.mapsUrl || '')) && (S.data.mapsUrl || '').trim()) {
      var hadGeo = !!S.data.geo; S.data.mapsUrl = lc.mapsUrl; S.data.geo = lc.geo;
      lsSet(LOCAL, { id: S.id || r.json.id, template: S.template, data: S.data }); preview();
      if (!hadGeo && lc.geo && S.step === 4) { renderBody(); var gs = $('geost'); if (gs) gs.textContent = 'Am pus pinul după linkul tău din Google Maps. Verifică-l pe hartă.'; }
    }
    if (!S.id) { S.id = r.json.id; history.replaceState(null, '', '/editor.html?id=' + S.id); lsSet(LOCAL, { id: S.id, template: S.template, data: S.data }); }
    dirty = false; status('Salvat în cont ✓');
    return true;
  }
  function flash(msg) { var e = d.querySelector('#body .err'); if (e) { e.textContent = msg; e.hidden = false; } else alert(msg); }

  // ---------- previzualizare ----------
  // Site-ul se randează la lățimea reală a dispozitivului ales și se micșorează ca să încapă în panou.
  var DEV = { phone: 390, tablet: 768, desktop: 1280 }, dev = 'phone';
  function fitFrame() {
    var f = $('frame'), pv = $('pv'); if (!f || !pv) return;
    var W = DEV[dev], fw = f.clientWidth, fh = f.clientHeight; if (!fw || !fh) return;
    var k = Math.min(1, fw / W);
    f.className = 'frame ' + dev;
    pv.style.width = W + 'px'; pv.style.height = Math.round(fh / k) + 'px';
    pv.style.transform = 'translateX(-50%) scale(' + k + ')';
    var ds = $('devsize'); if (ds) ds.textContent = W + ' px' + (k < 1 ? ' · ' + Math.round(k * 100) + '%' : '');
  }
  addEventListener('resize', fitFrame);
  function preview() {
    clearTimeout(pvTimer);
    pvTimer = setTimeout(function () {
      fitFrame();
      $('pv').srcdoc = ST.render(S.template, S.data, { preview: true, fontBase: location.origin + '/assets/fonts/tpl/', img: function (n) { return S.assets[n] || ''; } });
    }, 120);
  }

  // ---------- pași ----------
  function renderSteps() {
    $('steps').innerHTML = steps().map(function (n, i) { return '<button type="button" role="tab" data-step="' + i + '" aria-selected="' + (i === S.step) + '" title="' + esc(n) + '"><b>' + (i + 1) + '</b><span>' + esc(n) + '</span></button>'; }).join('');
    $('prev').style.visibility = S.step ? 'visible' : 'hidden';
    $('next').hidden = S.step === steps().length - 1;
    $('next').textContent = S.step === steps().length - 2 ? 'Gata, vezi prețul' : 'Continuă';
  }
  function go(i) {
    S.step = Math.max(0, Math.min(steps().length - 1, i)); renderSteps(); renderBody(); $('body').scrollTop = 0;
    var cur = d.querySelector('#steps [aria-selected="true"]'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  // Harta din editor (OpenStreetMap, prin Leaflet): click sau tragi pinul ca să alegi exact locul.
  // Pe site-ul final, aceleași coordonate apar pe harta Google.
  var picker = null, pin = null, IASI = [47.1585, 27.6014];
  function geoArr() { var g = ST.geo(S.data.geo); return g ? g.split(',').map(Number) : null; }
  function setPin(ll, msg) {
    S.data.geo = ll[0].toFixed(6) + ',' + ll[1].toFixed(6);
    if (picker) { if (pin) pin.setLatLng(ll); else addPin(ll); }
    var st = $('geost'); if (st) st.textContent = msg || 'Pin pus. Îl poți trage sau poți da click în alt loc pe hartă.';
    var x = $('geo-x'); if (!x && $('geo')) $('geo').insertAdjacentHTML('afterend', '<button type="button" class="plain danger" id="geo-x">Șterge pinul</button>');
    changed();
  }
  function addPin(ll) {
    pin = L.marker(ll, { draggable: true, autoPan: true, icon: L.divIcon({ className: '', html: '<div class="pinm"></div>', iconSize: [30, 30], iconAnchor: [15, 30] }), keyboard: true, title: 'Locația afacerii' }).addTo(picker);
    pin.on('dragend', function () { var p = pin.getLatLng(); setPin([p.lat, p.lng]); });
  }
  function killPicker() { if (picker) { picker.remove(); picker = null; pin = null; } }
  function initPicker() {
    killPicker();
    var el = $('locmap'); if (!el || !window.L) return;
    var g = geoArr();
    picker = L.map(el, { scrollWheelZoom: false, tap: true }).setView(g || IASI, g ? 17 : 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(picker);
    if (g) addPin(g);
    if (editable()) picker.on('click', function (e) { setPin([e.latlng.lat, e.latlng.lng]); });
    if (!g && S.data.address) search(S.data.address, true);
  }
  async function search(q, quiet) {
    q = String(q || '').trim(); var st = $('geost'); if (!q) return;
    if (!quiet && st) st.textContent = 'Caut „' + q + '”…';
    try {
      var r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=ro&q=' + encodeURIComponent(q));
      var j = r.ok ? await r.json() : [];
      if (!j.length) { if (st && !quiet) st.textContent = 'N-am găsit locul. Încearcă altfel sau dă click direct pe hartă.'; return; }
      var ll = [+j[0].lat, +j[0].lon];
      if (!picker) return;
      picker.setView(ll, 17);
      if (!quiet) setPin(ll, 'Am găsit locul. Verifică pinul; dacă nu e exact, trage-l sau dă click unde trebuie.');
      else if (st) st.textContent = 'Harta e centrată pe adresă. Dă click exact pe clădire ca să pui pinul.';
    } catch (e) { if (st && !quiet) st.textContent = 'Căutarea nu merge acum. Dă click direct pe hartă.'; }
  }
  function useMyLocation() {
    var st = $('geost');
    if (!navigator.geolocation) { if (st) st.textContent = 'Browserul tău nu poate da locația. Pune linkul din Google Maps.'; return; }
    if (st) st.textContent = 'Caut locația… (acceptă cererea browserului)';
    navigator.geolocation.getCurrentPosition(function (pos) {
      var ll = [pos.coords.latitude, pos.coords.longitude];
      if (picker) picker.setView(ll, 18);
      setPin(ll, 'Gata: pinul e pus exact unde ești acum (precizie ~' + Math.round(pos.coords.accuracy) + ' m). Îl poți trage dacă e nevoie.');
    }, function () { var s3 = $('geost'); if (s3) s3.textContent = 'N-am primit locația. Verifică permisiunea browserului sau pune linkul din Google Maps.'; }, { enableHighAccuracy: true, timeout: 15000 });
  }
  function field(key, label, opts) {
    opts = opts || {}; var max = ST.LIMITS[key] || 200, v = S.data[key] || '';
    var input = opts.area
      ? '<textarea id="f-' + key + '" data-k="' + key + '" maxlength="' + max + '" rows="' + (opts.rows || 4) + '" placeholder="' + esc(opts.ph || '') + '">' + esc(v) + '</textarea>'
      : '<input type="' + (opts.type || 'text') + '" id="f-' + key + '" data-k="' + key + '" maxlength="' + max + '" value="' + esc(v) + '" placeholder="' + esc(opts.ph || '') + '"' + (opts.type === 'tel' ? ' inputmode="tel"' : '') + ' autocomplete="off"/>';
    return '<label class="f" for="f-' + key + '">' + label + (opts.count ? '<span class="count" data-count="' + key + '">' + v.length + '/' + max + '</span>' : '') + '</label>' + input;
  }

  function renderBody() {
    var b = $('body'), t = T(), h = '';
    var ro = S.own ? '' : '<p class="note warn">Vezi site-ul clientului ca administrator. Modificările nu se salvează.</p>';
    switch (S.step) {
      case 0:
        var cat = S.cat || ST.catOf(S.template), C = ST.CATS.filter(function (c) { return c.id === cat; })[0] || ST.CATS[0];
        h = '<h2>Alege domeniul</h2><p class="sub">Pornești de la un site deja completat pentru domeniul tău. Schimbi doar ce e al tău.</p>' +
          (S.catPicked ? '<p class="cat-cur"><span>Domeniu: <b>' + esc(C.label) + '</b></span><button type="button" class="plain" id="cat-change">Alt domeniu</button></p>'
            : '<ul class="cats" role="list">' + ST.CATS.map(function (c) { return '<li><button type="button" data-cat="' + c.id + '" aria-pressed="' + (c.id === C.id) + '"><b>' + esc(c.label) + '</b><small>' + esc(c.hint) + '</small><span class="n">' + c.keys.length + '</span></button></li>'; }).join('') + '</ul>') +
          '<h3 class="cat-h">' + esc(C.label) + ': alege un punct de plecare</h3>' +
          '<button type="button" class="surprise" id="surprise"><span class="die" aria-hidden="true">↻</span><span><b>Surprinde-mă</b><small>Un design la întâmplare din ' + esc(C.label) + ': șablon, culori, font și aranjare.</small></span></button>' +
          '<p class="lucky" id="lucky" aria-live="polite"></p><div class="tpls">' +
          C.keys.map(function (k) {
            var x = ST.TEMPLATES[k], dk = x.defaults.theme === 'dark';
            var A = x.defaults.accent, fg = dk ? '#f2f2f2' : '#151515';
            // Miniatură: același font, aceleași culori și același buton ca șablonul real.
            var sw = '<span class="sw" aria-hidden="true" style="background:' + (dk ? '#111' : A + '14') + ';color:' + fg + '">' +
              '<i class="sw-t" style="font-family:' + esc(x.font) + ';' + (x.upper ? 'text-transform:uppercase;' : '') + (x.italic ? 'font-style:italic;' : '') + '">' + esc(x.defaults.name) + '</i>' +
              '<i class="sw-l" style="background:' + fg + '"></i><i class="sw-b" style="background:' + A + '"></i></span>';
            return '<button type="button" class="tpl" data-tpl="' + k + '" aria-pressed="' + (k === S.template) + '">' + sw + '<strong>' + esc(x.label) + '</strong><small>' + esc(x.itemsHint) + '</small></button>';
          }).join('') + '</div>';
        break;
      case 1:
        h = '<h2>Numele și stilul</h2><p class="sub">Așa te vor vedea clienții tăi.</p>' +
          field('name', 'Numele afacerii', { ph: t.defaults.name }) +
          field('tagline', 'Slogan (o frază)', { count: true, ph: t.defaults.tagline }) +
          field('about', 'Despre', { area: true, count: true, rows: 5, ph: 'Câteva fraze despre tine sau afacerea ta' }) +
          field('cta', 'Textul butonului principal', { ph: t.cta }) +
          '<label class="f">Culoarea principală</label><div class="swatches" id="sw">' +
          SWATCHES.map(function (c) { return '<button type="button" data-c="' + c + '" style="background:' + c + '" aria-label="Culoare ' + c + '" aria-pressed="' + (S.data.accent === c) + '"></button>'; }).join('') +
          '<input type="color" id="f-accent" value="' + esc(S.data.accent) + '" aria-label="Altă culoare"/></div>' +
          '<label class="f">Fundal</label><div class="seg" id="theme"><button type="button" data-th="light" aria-pressed="' + (S.data.theme === 'light') + '">Luminos</button><button type="button" data-th="dark" aria-pressed="' + (S.data.theme === 'dark') + '">Întunecat</button></div>' +
          '<label class="f">Fontul titlurilor</label><div class="opts" id="o-font">' + Object.keys(ST.FONTS).map(function (k) { var f = ST.FONTS[k], cur = S.data.font || t.fontKey; return '<button type="button" data-font="' + k + '" aria-pressed="' + (cur === k) + '" style="font-family:' + esc(f.css) + ';' + (f.upper ? 'text-transform:uppercase;' : '') + (f.italic ? 'font-style:italic;' : '') + 'font-weight:700">' + f.label + '</button>'; }).join('') + '</div>' +
          '<label class="f">Colțuri</label><div class="opts" id="o-corners">' + Object.keys(ST.CORNERS).map(function (k) { return '<button type="button" data-corners="' + k + '" aria-pressed="' + (S.data.corners === k) + '" style="border-radius:' + ST.CORNERS[k].r + '">' + ST.CORNERS[k].label + '</button>'; }).join('') + '</div>' +
          '<label class="f">Prima secțiune</label><div class="seg" id="o-layout">' + Object.keys(ST.LAYOUTS).map(function (k) { return '<button type="button" data-layout="' + k + '" aria-pressed="' + ((S.data.layout || 'split') === k) + '">' + ST.LAYOUTS[k] + '</button>'; }).join('') + '</div>' +
          '<p><button type="button" class="shuffle" id="shuffle">Amestecă stilul (culori, font, colțuri)</button></p>';
        break;
      case 2:
        if (!session) {
          h = '<h2>Pozele tale</h2><p class="sub">Logo, o poză mare pentru început și până la 6 poze în galerie.</p><p class="note">Ca să urci poze, intră în cont cu Google. Textele scrise până acum rămân salvate.</p><p><button type="button" class="btn" id="login">Intră cu Google</button></p><p class="sub" style="margin-top:14px">Poți sări peste pas: site-ul arată bine și fără poze.</p>';
        } else {
          var slot = function (kind, label, hint) {
            var f = S.data[kind], u = f && S.assets[f];
            return '<label class="f">' + label + '</label><div class="slot">' + (u ? '<img src="' + esc(u) + '" alt=""/>' : '<span class="ph">＋</span>') +
              '<span class="t">' + (f ? 'Poză încărcată' : 'Nicio poză') + '<small>' + hint + '</small></span>' +
              (f ? '<button type="button" class="plain danger" data-rm="' + kind + '">Șterge</button>' : '') +
              '<span class="btn sm ghost up">' + (f ? 'Schimbă' : 'Alege') + '<input type="file" accept="image/*" data-up="' + kind + '"/></span></div>';
          };
          h = '<h2>Pozele tale</h2><p class="sub">Le micșorez automat, ca site-ul să se încarce repede.</p>' + ro +
            slot('logo', 'Logo', 'Pătrat, apare lângă nume') + slot('hero', 'Poza principală', 'Apare mare, în spatele numelui') +
            '<label class="f">Galerie <span class="count">' + S.data.gallery.length + '/6</span></label><div class="gal">' +
            S.data.gallery.map(function (f, i) { return '<figure><img src="' + esc(S.assets[f] || '') + '" alt=""/><button type="button" data-rmg="' + i + '" aria-label="Șterge poza">×</button></figure>'; }).join('') +
            (S.data.gallery.length < 6 ? '<label class="add">＋ Adaugă<input type="file" accept="image/*" multiple data-up="gallery"/></label>' : '') + '</div>' +
            '<p class="err" hidden></p><p class="sub" id="upst" aria-live="polite" style="margin-top:10px"></p>';
        }
        break;
      case 3:
        h = '<h2>' + esc(t.itemsLabel) + '</h2><p class="sub">' + esc(t.itemsHint) + '. Prețul e opțional.</p><ul class="items" id="items">' +
          S.data.items.map(function (it, i) {
            return '<li><input type="text" data-i="' + i + '" data-f="name" maxlength="60" value="' + esc(it.name) + '" placeholder="Nume" aria-label="Nume"/>' +
              '<input type="text" data-i="' + i + '" data-f="price" maxlength="24" value="' + esc(it.price) + '" placeholder="Preț" aria-label="Preț"/>' +
              '<input class="d" type="text" data-i="' + i + '" data-f="desc" maxlength="160" value="' + esc(it.desc) + '" placeholder="Descriere scurtă (opțional)" aria-label="Descriere"/>' +
              '<span class="ctl">' + (i ? '<button type="button" class="plain" data-up-i="' + i + '">↑ Sus</button>' : '') + '<button type="button" class="plain danger" data-del-i="' + i + '">Șterge</button></span></li>';
          }).join('') + '</ul>' + (S.data.items.length < ST.LIMITS.items ? '<p><button type="button" class="btn ghost sm" id="add-item">＋ Adaugă</button></p>' : '');
        break;
      case 4:
        h = '<h2>Contact și program</h2><p class="sub">Butonul principal duce pe WhatsApp, dacă îl completezi.</p>' +
          field('phone', 'Telefon', { type: 'tel', ph: '07xx xxx xxx' }) + field('whatsapp', 'WhatsApp', { type: 'tel', ph: '07xx xxx xxx' }) +
          field('instagram', 'Instagram', { ph: 'numele.tau' }) + field('email', 'Email', { type: 'email', ph: 'contact@exemplu.ro' }) +
          ((t.social || S.data.twitch || S.data.youtube || S.data.discord || S.data.tiktok) ? field('twitch', 'Twitch', { ph: 'numele canalului' }) + field('youtube', 'YouTube', { ph: '@canalul' }) + field('discord', 'Discord (codul invitației)', { ph: 'ex: abc123 din discord.gg/abc123' }) + field('tiktok', 'TikTok', { ph: '@cont' }) : '') +
          field('address', 'Adresă', { ph: 'Strada, număr, oraș' }) +
          (['twitch', 'youtube', 'discord', 'tiktok', 'instagram'].some(function (k) { return S.data[k] && S.data[k] === t.defaults[k]; }) ? '<p class="note warn" style="margin:6px 0 10px">Conturile de rețele sunt încă cele de exemplu. Pune-le pe ale tale sau șterge-le, altfel butoanele duc la conturi străine.</p>' : '') +
          (S.data.address && S.data.address === t.defaults.address ? '<p class="note warn" style="margin:6px 0 10px">Adresa e încă cea de exemplu. Scrie adresa ta, ca să apară corect pe site.</p>' : '') +
          '<label class="f" for="locq">Locația pe hartă</label><div class="locbox"><div class="locsearch"><input type="search" id="locq" placeholder="Caută: stradă, oraș sau numele locului" value="' + esc(S.data.address || '') + '" autocomplete="off"/><button type="button" class="btn sm" id="locgo">Caută</button></div>' +
          '<div class="locmap" id="locmap" role="application" aria-label="Hartă: dă click ca să alegi locul"></div>' +
          '<div class="locbtns"><button type="button" class="btn ghost sm" id="geo">Sunt acum la afacere</button>' + (S.data.geo ? '<button type="button" class="plain danger" id="geo-x">Șterge locația exactă</button>' : '') + '</div>' +
          '<p class="sub" id="geost" style="font-size:13px;margin:6px 0 0">' + (S.data.geo ? 'Pin pus. Îl poți trage sau poți da click în alt loc pe hartă.' : 'Dă click pe hartă exact unde e afacerea (sau caută mai sus). Pinul se poate trage după aceea.') + '</p></div>' +
          field('mapsUrl', 'Link Google Maps (opțional)', { ph: 'https://maps.app.goo.gl/…' }) +
          '<p class="sub" style="font-size:13px;margin:4px 0 12px">În aplicația Google Maps caută-ți afacerea, apasă <b>Distribuie</b> → <b>Copiază linkul</b> și lipește-l aici. Butonul „Deschide în Google Maps” de pe site va duce exact la ea.</p>' +
          '<label class="f">' + esc(t.hoursLabel || 'Program') + ' (lasă gol zilele în care nu vrei să apară)</label><div class="hours">' +
          ST.DAYS.map(function (day, i) { return '<span>' + day + '</span><input type="text" data-h="' + i + '" maxlength="30" value="' + esc(S.data.hours[i]) + '" placeholder="ex: 09:00–18:00 sau Închis" aria-label="' + day + '"/>'; }).join('') + '</div>';
        break;
      case 5:
        var L = ST.LIMITS, rv = S.data.reviews || [], fq = S.data.faq || [];
        h = '<h2>Extra</h2><p class="sub">Opțional. Secțiunile apar pe site doar dacă le completezi.</p>' +
          field('notice', 'Bară de anunț, sus pe site', { count: true, ph: 'ex: -20% la prima vizită în ianuarie' }) +
          '<label class="f">Recenzii de la clienți <span class="count">' + rv.length + '/' + L.reviews + '</span></label>' +
          '<p class="sub" style="margin:-4px 0 10px;font-size:13px">Pune doar păreri reale, primite de la clienți (de pe Google, Facebook sau în mesaje).</p>' +
          '<ul class="items" id="revs">' + rv.map(function (r, i) {
            return '<li><textarea class="d" rows="2" data-l="reviews" data-i="' + i + '" data-f="text" maxlength="' + L.reviewText + '" placeholder="Ce a spus clientul" aria-label="Recenzie">' + esc(r.text) + '</textarea>' +
              '<input class="d" type="text" data-l="reviews" data-i="' + i + '" data-f="name" maxlength="' + L.reviewName + '" value="' + esc(r.name) + '" placeholder="Numele clientului (ex: Maria P.)" aria-label="Nume"/>' +
              '<span class="ctl"><button type="button" class="plain danger" data-del-l="reviews:' + i + '">Șterge</button></span></li>';
          }).join('') + '</ul>' + (rv.length < L.reviews ? '<p><button type="button" class="btn ghost sm" data-add="reviews">＋ Adaugă o recenzie</button></p>' : '') +
          '<label class="f">Întrebări frecvente <span class="count">' + fq.length + '/' + L.faq + '</span></label>' +
          '<ul class="items" id="faqs">' + fq.map(function (f, i) {
            return '<li><input class="d" type="text" data-l="faq" data-i="' + i + '" data-f="q" maxlength="' + L.faqQ + '" value="' + esc(f.q) + '" placeholder="Întrebarea" aria-label="Întrebare"/>' +
              '<textarea class="d" rows="2" data-l="faq" data-i="' + i + '" data-f="a" maxlength="' + L.faqA + '" placeholder="Răspunsul" aria-label="Răspuns">' + esc(f.a) + '</textarea>' +
              '<span class="ctl"><button type="button" class="plain danger" data-del-l="faq:' + i + '">Șterge</button></span></li>';
          }).join('') + '</ul><p class="row-btns">' + (fq.length < L.faq ? '<button type="button" class="btn ghost sm" data-add="faq">＋ Adaugă o întrebare</button>' : '') +
          (fq.length < L.faq && ST.SUGGEST_FAQ[S.template] ? ' <button type="button" class="btn ghost sm" id="sugg">Întrebări sugerate</button>' : '') + '</p>';
        break;
      case 6:
        h = renderFinal();
        break;
    }
    if (locked() && S.step !== LAST) {
      h = '<div class="note ok lockbar"><strong>Site-ul ăsta e plătit.</strong> Îl poți descărca oricând (pasul Gata sau din cont). Ca să schimbi ceva, fă o versiune nouă: o copie pe care o comanzi separat.' +
        (S.own ? '<p style="margin:10px 0 0"><button type="button" class="btn sm" id="dup">Fă o versiune nouă</button></p>' : '') + '<p class="err" hidden></p></div>' +
        '<fieldset class="lock" disabled>' + h + '</fieldset>';
    }
    killPicker();
    b.innerHTML = h;
    if (S.step === 4) initPicker();
  }

  function renderFinal() {
    var lang = d.documentElement.lang === 'en' ? 'en' : 'ro';
    var o = S.order;
    if (o && o.unlocked) {
      return '<h2>Site-ul tău e gata</h2><p class="note ok">Plata e confirmată. Poți descărca site-ul oricând, și din contul tău.</p>' +
        '<p><button type="button" class="btn" id="dl">Descarcă site-ul (ZIP)</button></p>' + (S.own ? '<p class="sub">Vrei să schimbi ceva? <button type="button" class="plain" id="dup">Fă o versiune nouă ›</button></p>' : '') + '<p class="sub">În arhivă găsești și instrucțiuni simple pentru a-l pune online gratuit. Prin descărcare ești de acord cu livrarea imediată a conținutului digital.</p><p class="err" hidden></p>';
    }
    if (o) {
      return '<h2>Comanda e trimisă</h2><p class="code">' + esc(o.code) + '</p>' +
        '<p class="sub">Îți răspund pe site, în conversația comenzii, cu detaliile de plată. După ce confirm plata, aici și în contul tău apare butonul de descărcare.</p>' +
        '<p><a class="btn" id="tochat" href="/#cont">Deschide conversația</a></p>' +
        '<p class="sub" style="margin-top:14px">Poți continua să modifici site-ul până la descărcare.</p>';
    }
    var list = '<ul class="list"><li>Site-ul complet, gata de pus online</li><li>Pozele tale, optimizate</li><li>Arată bine pe telefon și calculator</li><li>Instrucțiuni pas cu pas pentru publicare</li></ul>';
    if (!session) return '<h2>Îți place?</h2><p class="price">' + PRICE[lang] + '</p>' + list + '<p class="note" style="margin-top:16px">Intră în cont ca să-ți salvăm site-ul și să primești codul comenzii.</p><p><button type="button" class="btn" id="login">Intră cu Google</button></p>';
    return '<h2>Îți place?</h2><p class="price">' + PRICE[lang] + '</p>' + list +
      '<label class="f" for="f-ig">Instagram (opțional)</label><input type="text" id="f-ig" maxlength="40" placeholder="@numele.tau sau al afacerii" autocapitalize="none" autocomplete="off"/>' +
      '<p class="sub" style="margin-top:12px">Primești un cod și vorbim aici, pe site: îți trimit detaliile de plată, plătești prin transfer, iar eu deblochez descărcarea.</p>' +
      '<p><button type="button" class="btn" id="buy">Vreau site-ul</button></p><p class="err" hidden></p>' +
      '<p class="sub" style="font-size:12px">Site-ul e conținut digital: după ce îl descarci, nu mai poți cere banii înapoi. Detalii în <a href="/termeni.html" target="_blank" rel="noopener">Termeni</a>.</p>';
  }

  // ---------- poze ----------
  function resize(file, max, keepPng) {
    return new Promise(function (ok, bad) {
      var im = new Image(), url = URL.createObjectURL(file);
      im.onload = function () {
        var s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = d.createElement('canvas');
        c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
        var x = c.getContext('2d'); if (!keepPng) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
        x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : bad(new Error('Poza nu a putut fi procesată.')); }, keepPng ? 'image/png' : 'image/jpeg', 0.85);
      };
      im.onerror = function () { bad(new Error('Fișierul nu e o poză validă.')); };
      im.src = url;
    });
  }
  async function upload(kind, files) {
    var st = $('upst');
    if (!S.id && !(await save(true))) return;
    for (var i = 0; i < files.length; i++) {
      if (kind === 'gallery' && S.data.gallery.length >= 6) break;
      try {
        if (st) st.textContent = 'Se încarcă poza ' + (i + 1) + ' din ' + files.length + '…';
        var png = kind === 'logo' && /png/.test(files[i].type);
        var blob = await resize(files[i], kind === 'logo' ? 512 : kind === 'hero' ? 2000 : 1600, png);
        var r = await api('POST', '/api/sites', { action: 'upload', id: S.id, kind: kind, size: blob.size, type: blob.type });
        if (!r.ok) throw new Error(r.json.error || 'Nu am putut încărca poza.');
        var put = await fetch(r.json.url, { method: 'PUT', headers: { 'Content-Type': blob.type, 'x-upsert': 'true' }, body: blob });
        if (!put.ok) throw new Error('Încărcarea a eșuat. Încearcă din nou.');
        if (kind === 'gallery') S.data.gallery.push(r.json.file);
        else { var old = S.data[kind]; S.data[kind] = r.json.file; if (old) api('POST', '/api/sites', { action: 'delete-asset', id: S.id, file: old }); }
      } catch (e) { flash(e.message); }
    }
    changed(); await save(false); await refreshAssets(); renderBody(); preview();
  }
  // Linkuri temporare de la server (previzualizarea izolată nu poate citi pozele din memoria browserului).
  async function refreshAssets() {
    if (!S.id) return;
    var g = await api('GET', '/api/sites?id=' + S.id);
    if (g.ok) { S.assets = g.json.assets || {}; if (g.json.order) S.order = g.json.order; }
  }
  function removeAsset(file) { if (file && S.id) api('POST', '/api/sites', { action: 'delete-asset', id: S.id, file: file }); }

  // ---------- evenimente ----------
  d.addEventListener('input', function (e) {
    var el = e.target;
    if (!editable() && el.closest('#body')) return;
    if (el.dataset.k) {
      S.data[el.dataset.k] = el.value;
      var c = d.querySelector('[data-count="' + el.dataset.k + '"]'); if (c) c.textContent = el.value.length + '/' + (ST.LIMITS[el.dataset.k] || '');
      changed();
    } else if (el.dataset.i !== undefined && el.dataset.f && !el.dataset.l) { S.data.items[+el.dataset.i][el.dataset.f] = el.value; changed(); }
    else if (el.dataset.l && el.dataset.i !== undefined) { S.data[el.dataset.l][+el.dataset.i][el.dataset.f] = el.value; changed(); }
    else if (el.dataset.h !== undefined) { S.data.hours[+el.dataset.h] = el.value; changed(); }
    else if (el.id === 'f-accent') { S.data.accent = el.value; changed(); d.querySelectorAll('#sw [data-c]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); }
  });
  d.addEventListener('keydown', function (e) { if (e.target.id === 'locq' && e.key === 'Enter') { e.preventDefault(); search(e.target.value); } });
  d.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset && el.dataset.up && el.files && el.files.length) { upload(el.dataset.up, Array.prototype.slice.call(el.files)); el.value = ''; }
  });
  d.addEventListener('click', function (e) {
    var t = e.target.closest('button,a'); if (!t) return;
    if (t.dataset.step !== undefined) return go(+t.dataset.step);
    if (t.id === 'next') return go(S.step + 1);
    if (t.id === 'prev') return go(S.step - 1);
    if (t.dataset.mtab) { setTimeout(fitFrame, 0); $('app').dataset.tab = t.dataset.mtab; d.querySelectorAll('[data-mtab]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === t)); }); return; }
    if (t.dataset.dev) { dev = t.dataset.dev; d.querySelectorAll('[data-dev]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.dev === dev)); }); fitFrame(); return; }
    if (t.id === 'login') return goLogin();
    if (t.id === 'dup') return duplicate();
    if (!editable() && t.closest('#body') && t.id !== 'dl' && t.id !== 'tochat' && t.id !== 'login') return;
    if (t.dataset.cat) {
      S.cat = t.dataset.cat; S.catPicked = true;
      // domeniul nou pornește direct cu primul lui șablon (textele scrise de client rămân)
      var CK = ST.CATS.filter(function (c) { return c.id === S.cat; })[0].keys;
      if (CK.indexOf(S.template) < 0) { useTpl(CK[0]); renderSteps(); changed(); }
      renderBody(); var h2 = d.querySelector('#body h2'); if (h2 && h2.scrollIntoView) h2.scrollIntoView({ block: 'start' }); return; }
    if (t.id === 'cat-change') { S.catPicked = false; renderBody(); return; }
    if (t.dataset.tpl) { useTpl(t.dataset.tpl); renderSteps(); renderBody(); changed(); return; }
    if (t.id === 'surprise') return surprise(t);
    if (t.id === 'geo') return useMyLocation();
    if (t.id === 'geo-x') { S.data.geo = ''; renderBody(); changed(); return; }
    if (t.id === 'locgo') return search(($('locq') || {}).value);
    if (t.dataset.add) { var lst = S.data[t.dataset.add] = S.data[t.dataset.add] || []; lst.push(t.dataset.add === 'faq' ? { q: '', a: '' } : { name: '', text: '' }); renderBody(); var f = d.querySelectorAll('#' + (t.dataset.add === 'faq' ? 'faqs' : 'revs') + ' li:last-child [data-f]'); if (f[0]) f[0].focus(); changed(); return; }
    if (t.dataset.delL) { var pp = t.dataset.delL.split(':'); S.data[pp[0]].splice(+pp[1], 1); renderBody(); changed(); return; }
    if (t.id === 'sugg') {
      var have = (S.data.faq || []).map(function (f) { return f.q; });
      S.data.faq = (S.data.faq || []).concat(ST.SUGGEST_FAQ[S.template].filter(function (x) { return have.indexOf(x[0]) < 0; }).map(function (x) { return { q: x[0], a: x[1] }; })).slice(0, ST.LIMITS.faq);
      renderBody(); changed(); return;
    }
    if (t.id === 'shuffle') { Object.assign(S.data, ST.randomLook(S.data)); renderBody(); changed(); return; }
    if (t.dataset.font || t.dataset.corners || t.dataset.layout) {
      var key = t.dataset.font ? 'font' : t.dataset.corners ? 'corners' : 'layout';
      S.data[key] = t.dataset[key];
      t.parentNode.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === t)); });
      changed(); return;
    }
    if (t.dataset.c) { S.data.accent = t.dataset.c; d.querySelectorAll('#sw [data-c]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === t)); }); $('f-accent').value = t.dataset.c; changed(); return; }
    if (t.dataset.th) { S.data.theme = t.dataset.th; d.querySelectorAll('#theme [data-th]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === t)); }); changed(); return; }
    if (t.id === 'add-item') { S.data.items.push({ name: '', price: '', desc: '' }); renderBody(); var ins = d.querySelectorAll('#items li:last-child input'); if (ins[0]) ins[0].focus(); changed(); return; }
    if (t.dataset.delI !== undefined) { S.data.items.splice(+t.dataset.delI, 1); renderBody(); changed(); return; }
    if (t.dataset.upI !== undefined) { var i = +t.dataset.upI, a = S.data.items; a.splice(i - 1, 0, a.splice(i, 1)[0]); renderBody(); changed(); return; }
    if (t.dataset.rm) { removeAsset(S.data[t.dataset.rm]); S.data[t.dataset.rm] = ''; renderBody(); changed(); return; }
    if (t.dataset.rmg !== undefined) { removeAsset(S.data.gallery.splice(+t.dataset.rmg, 1)[0]); renderBody(); changed(); return; }
    if (t.id === 'buy') return buy();
    if (t.id === 'tochat') { try { sessionStorage.setItem('aman.openchat', S.order && S.order.id || ''); } catch (x) {} return; }
    if (t.id === 'dl') return download();
  });

  // „Surprinde-mă”: dacă textele sunt încă cele de exemplu, schimbă și șablonul; altfel păstrează conținutul clientului și schimbă doar aspectul.
  function surprise(btn) {
    var fresh = pristine();
    var keepImgs = { logo: S.data.logo, hero: S.data.hero, gallery: S.data.gallery };
    if (fresh) {
      var pool = (ST.CATS.filter(function (c) { return c.id === (S.cat || ST.catOf(S.template)); })[0] || ST.CATS[0]).keys;
      var keys = pool.filter(function (k) { return k !== S.template; });
      if (keys.length) S.template = keys[Math.floor(Math.random() * keys.length)];
      S.data = Object.assign(ST.starter(S.template), keepImgs);
    }
    Object.assign(S.data, ST.randomLook(S.data));
    renderSteps(); renderBody(); changed();
    var b = $('surprise'); if (b) { b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); }
    var f = ST.FONTS[S.data.font], l = $('lucky');
    if (l) l.textContent = 'Design nou: ' + T().label + ' · font ' + f.label.toLowerCase() + ' · ' + (S.data.theme === 'dark' ? 'întunecat' : 'luminos') + (fresh ? '' : ' · textele tale au rămas');
  }

  async function duplicate() {
    var btn = $('dup'); if (btn) { btn.disabled = true; btn.textContent = 'Se copiază…'; }
    var r = await api('POST', '/api/sites', { action: 'duplicate', id: S.id });
    if (!r.ok) { if (btn) { btn.disabled = false; btn.textContent = 'Fă o versiune nouă'; } return flash(r.json.error || 'Nu am putut face copia.'); }
    lsSet(LOCAL, { id: r.json.id, template: S.template, data: S.data });
    location.href = '/editor.html?id=' + r.json.id;
  }
  async function buy() {
    var btn = $('buy'); btn.disabled = true;
    if (!(await save(true))) { btn.disabled = false; return; }
    var r = await api('POST', '/api/sites', { action: 'order', id: S.id, instagram: ($('f-ig') || {}).value || '', lang: d.documentElement.lang });
    if (!r.ok) { btn.disabled = false; return flash(r.json.error || 'Nu am putut trimite comanda.'); }
    S.order = { id: r.json.id, code: r.json.code, status: r.json.status, unlocked: false };
    renderBody();
  }
  async function download() {
    var tk = await token(); if (!tk) return goLogin();
    var btn = $('dl'); btn.disabled = true; btn.textContent = 'Se pregătește…';
    var r = await fetch('/api/site-export?id=' + S.id, { headers: { Authorization: 'Bearer ' + tk } });
    btn.disabled = false; btn.textContent = 'Descarcă site-ul (ZIP)';
    if (!r.ok) { var j = await r.json().catch(function () { return {}; }); return flash(j.error || 'Descărcarea nu a mers.'); }
    var cd = r.headers.get('Content-Disposition') || '', m = cd.match(/filename="([^"]+)"/);
    var a = d.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = m ? m[1] : 'site.zip';
    d.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- pornire ----------
  (async function init() {
    try { var r = await fetch('/api/config', { cache: 'no-store' }); cfg = r.ok ? await r.json() : { auth: false }; } catch (e) { cfg = { auth: false }; }
    await token();
    var id = new URLSearchParams(location.search).get('id');
    var local = lsGet(LOCAL);
    if (id && session) {
      var g = await api('GET', '/api/sites?id=' + encodeURIComponent(id));
      if (g.ok) {
        S.id = g.json.site.id; S.template = g.json.site.template; S.data = ST.normalize(S.template, g.json.site.data);
        S.assets = g.json.assets || {}; S.order = g.json.order; S.own = g.json.site.own;
        if (local && local.id === S.id && S.own && !(S.order && S.order.unlocked)) { S.data = ST.normalize(S.template, Object.assign({}, S.data, local.data, { logo: S.data.logo, hero: S.data.hero, gallery: S.data.gallery })); }
        status(!S.own ? 'Doar vizualizare' : (S.order && S.order.unlocked) ? 'Plătit · blocat' : 'Salvat în cont ✓');
      } else { history.replaceState(null, '', '/editor.html'); if (local && local.id === id) { delete local.id; lsSet(LOCAL, local); } }
    } else if (local && local.template && ST.TEMPLATES[local.template]) {
      S.template = local.template; S.data = ST.normalize(S.template, local.data);
      if (local.id && session) { S.id = local.id; history.replaceState(null, '', '/editor.html?id=' + S.id); return init(); }
    }
    if (!session) status('Salvat pe acest dispozitiv');
    else if (!S.id) status('');
    if (S.id && session && !S.order) { var g2 = await api('GET', '/api/sites?id=' + S.id); if (g2.ok) { S.order = g2.json.order; S.assets = g2.json.assets || S.assets; } }
    renderSteps(); renderBody(); preview();
    // Revine pe pagină: verificăm dacă plata a fost confirmată.
    d.addEventListener('visibilitychange', async function () {
      if (d.hidden || !S.id || !session || !S.order || S.order.unlocked) return;
      var g3 = await api('GET', '/api/sites?id=' + S.id);
      if (g3.ok && g3.json.order && g3.json.order.unlocked) { S.order = g3.json.order; if (S.step === LAST) renderBody(); }
    });
  })();
})();
