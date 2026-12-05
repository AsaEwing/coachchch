// Shared demo theme: 4 base colors per palette, derived tokens via color-mix.
(function () {
  var P = {
    celadon: { dark: ['#26343c', '#3a4e5a', '#ede8e0', '#7aada0', '#14201c'], light: ['#ede8e0', '#f8f5ef', '#252220', '#3f7569', '#ffffff'] },
    gunjo: { dark: ['#1a2630', '#24323e', '#ede8e0', '#8fa9d6', '#14203a'], light: ['#ece7de', '#faf7f1', '#1a3040', '#2f4f86', '#ffffff'] },
    rokusho: { dark: ['#1c2622', '#27332e', '#ece8de', '#6fb38f', '#0e2219'], light: ['#ebe7dc', '#f9f7f1', '#1f2a24', '#2f6b4f', '#ffffff'] },
    shusha: { dark: ['#23201e', '#312c29', '#ede8e0', '#e07a5f', '#2a0f08'], light: ['#efe9df', '#fbf8f2', '#252220', '#b14a2e', '#ffffff'] },
    kincha: { dark: ['#22262a', '#2f353a', '#ede8e0', '#c9a46e', '#2a1d0a'], light: ['#e9e3d8', '#f8f5ef', '#252220', '#8a6a40', '#ffffff'] },
    haizakura: { dark: ['#2a2b31', '#36373f', '#ede8e0', '#c8a49a', '#2c1813'], light: ['#eee8e2', '#fbf8f5', '#2a2224', '#8f5a4e', '#ffffff'] }
  };
  var ORDER = ['celadon', 'gunjo', 'rokusho', 'shusha', 'kincha', 'haizakura'];
  var STATUS = {
    dark: { warn: '#d4b06a', ok: '#7aada0', over: '#a99ac4' },
    light: { warn: '#9a6b1f', ok: '#3f7569', over: '#6b5a8e' }
  };
  var KEY = 'cc-demo-theme';
  function read() {
    try { var v = JSON.parse(localStorage.getItem(KEY)); if (v && P[v.p]) return v; } catch (e) {}
    return { p: 'celadon', m: 'dark', v: 'orig' };
  }
  // Variants: orig = palette as picked; aa = Gemini's WCAG AA tweaks; keep = AA but keep celadon dark surface #3a4e5a.
  function colors(p, m, variant) {
    var c = P[p][m].slice(), s = { warn: STATUS[m].warn, ok: STATUS[m].ok, over: STATUS[m].over }, mp = 62;
    if (variant === 'aa' || variant === 'keep') {
      mp = m === 'dark' ? 64 : 70;
      if (m === 'dark') { s.over = '#b1a2cc'; s.ok = '#7fb3a6'; } else { s.warn = '#8c5f18'; }
      if (p === 'celadon' && m === 'dark') {
        if (variant === 'aa') { c[1] = '#2d3c45'; c[3] = '#7fb3a6'; }
        else { c[3] = '#98c9bc'; s.ok = '#98c9bc'; s.over = '#c2b5da'; s.warn = '#dcba78'; mp = 76; }
      }
    }
    return { c: c, s: s, mp: mp };
  }
  function apply(v) {
    var x = colors(v.p, v.m, v.v || 'orig'), c = x.c, s = x.s, r = document.documentElement.style;
    var mix = function (a, pct, b) { return 'color-mix(in srgb, ' + a + ' ' + pct + '%, ' + b + ')'; };
    var t = {
      bg: c[0], surface: c[1], text: c[2], accent: c[3], on: c[4],
      inset: v.m === 'dark' ? mix(c[0], 70, '#000') : c[0],
      line: mix(c[2], 20, c[0]), line2: mix(c[2], 32, c[0]),
      muted2: mix(c[2], 48, c[0]), muted: mix(c[2], x.mp, c[0]), text2: mix(c[2], 85, c[0]),
      'accent-hi': mix(c[3], 70, c[2]), 'accent-dim': mix(c[3], 35, c[0]),
      warn: s.warn, ok: s.ok, over: s.over,
      'warn-dim': mix(s.warn, 25, c[0]), 'over-dim': mix(s.over, 25, c[0]), 'bad-dim': mix(c[3], 25, c[0]),
      muscle: mix(c[2], 35, c[1])
    };
    for (var k in t) r.setProperty('--' + k, t[k]);
    r.setProperty('color-scheme', v.m);
  }
  var bc = 'BroadcastChannel' in window ? new BroadcastChannel(KEY) : null;
  function set(p, m, variant) {
    var v = read(); if (p) v.p = p; if (m) v.m = m; if (variant) v.v = variant;
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
    apply(v); if (bc) bc.postMessage(v);
    window.dispatchEvent(new CustomEvent('cc-theme', { detail: v }));
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(read()); });
  if (bc) bc.onmessage = function (e) { apply(e.data); };
  window.ccTheme = { set: set, get: read, order: ORDER, colors: colors };
  apply(read());
})();
