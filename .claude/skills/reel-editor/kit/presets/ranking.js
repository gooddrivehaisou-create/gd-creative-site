  // ---- ランキング motion
  function word(sel, at) { tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.08, ease: 'none' }, at); }
  function reveal(sel, at) { tl.fromTo(sel, { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power3.out' }, at); }
  function cardIn(sel, at) { tl.fromTo(sel, { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, at); }
  function cardOut(sel, end) { tl.to(sel, { opacity: 0, y: 60, duration: 0.14, ease: 'power2.in' }, end - 0.15); }
  function numIn(sel, at) { tl.fromTo(sel + ' .in', { opacity: 0, scale: 1.4 }, { opacity: 1, scale: 1, duration: 0.2, ease: 'power3.out' }, at); }
  function check(sel, at) { checkWith(sel, at, '#FF9A2E', '#FFFFFF', '#FF9A2E', '#111111'); }
  let flip = 0;
  function layout(L, a) {
    show('#bgC', a, L === 'C');
    if (L !== 'C') { flip = 0; tl.set('#cam', { scale: 1.3, y: -110 }, a); }
  }
  function cut(at, from, to) { if (to === 'C') flash(at, 0.5); }
  function jump(at, L) { flip++; tl.set('#cam', { scale: flip % 2 ? 1.45 : 1.3, y: -110 }, at); }
