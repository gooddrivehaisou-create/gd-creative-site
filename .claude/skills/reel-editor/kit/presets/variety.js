  // ---- テロップ強めバラエティ motion
  function word(sel, at, j) { tl.fromTo(sel, { opacity: 0, scale: 1.6, rotation: j % 2 ? 4 : -4 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.16, ease: 'back.out(3)' }, at); }
  function reveal(sel, at) { tl.fromTo(sel, { opacity: 0, scale: 1.5 }, { opacity: 1, scale: 1, duration: 0.18, ease: 'back.out(3)' }, at); }
  function cardIn(sel, at) { tl.fromTo(sel, { opacity: 0, scale: 0.6, rotation: -6 }, { opacity: 1, scale: 1, rotation: -1.5, duration: 0.28, ease: 'back.out(2.2)' }, at); }
  function cardOut(sel, end) { tl.to(sel, { scale: 0.7, opacity: 0, duration: 0.12, ease: 'power2.in' }, end - 0.13); }
  function numIn(sel, at) { tl.fromTo(sel + ' .in', { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.25, ease: 'back.out(2.5)' }, at); }
  function check(sel, at) { checkWith(sel, at, '#FF3B3B', '#111111', '#FFE600', '#111111'); }
  let flip = 0;
  function layout(L, a) {
    show('#bgC', a, L === 'C'); show('#over', a, L !== 'C');
    if (L === 'A') tl.set('#cam', { scale: 1.12, y: 300 }, a);
    if (L === 'B') { flip = 0; tl.set('#cam', { scale: 1.3, y: -60 }, a); }
  }
  function cut(at, from, to, i) { if (to === 'C' || from === 'C') flash(at, 0.85); }
  function jump(at, L) {
    flip++;
    const s = L === 'A' ? (flip % 2 ? 1.2 : 1.12) : (flip % 2 ? 1.55 : 1.3);
    tl.fromTo('#cam', { scale: s * 1.06 }, { scale: s, duration: 0.12, ease: 'power3.out', immediateRender: false }, at);
    if (flip % 3 === 0) shake(at);
  }
