  // ---- ミニマル・シネマ motion
  document.getElementById('deco').innerHTML = '<div class="bar t"></div><div class="bar b"></div>';
  const SOFT = (sel, at, d = 0.45) => tl.fromTo(sel, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: d, ease: 'power2.out' }, at);
  function word(sel, at) { SOFT(sel, at, 0.4); }
  function reveal(sel, at) { SOFT(sel, at, 0.5); }
  function cardIn(sel, at) { SOFT(sel, at, 0.5); }
  function cardOut(sel, end) { tl.to(sel, { opacity: 0, duration: 0.3, ease: 'power1.in' }, end - 0.3); }
  function numIn(sel, at) { tl.fromTo(sel + ' .in', { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power1.out' }, at); }
  function check(sel, at) { checkWith(sel, at, '#C9A86A', '#F1EADF', 'rgba(201,168,106,0.25)', '#F1EADF'); }
  let flip = 0, base = 1.12;
  function layout(L, a, b) {
    show('#bgC', a, L === 'C');
    if (L !== 'C') {
      base = L === 'A' ? 1.1 : 1.2; flip = 0;
      tl.fromTo('#cam', { scale: base, y: L === 'A' ? 60 : -40 }, { scale: base + 0.06, duration: Math.max(0.5, b - a), ease: 'none', immediateRender: false }, a);
    }
  }
  function cut(at, from, to) { if (from === 'C' || to === 'C') dip(at); }
  function jump(at, L) { if (L !== 'C') { flip++; tl.set('#cam', { x: flip % 2 ? 18 : 0 }, at); } }
