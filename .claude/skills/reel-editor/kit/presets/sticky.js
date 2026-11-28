  // ---- ビジネス・浮遊カード motion
  function word(sel, at) { tl.fromTo(sel, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.14, ease: 'power3.out' }, at); }
  function reveal(sel, at) { tl.fromTo(sel, { opacity: 0, y: 24, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.25, ease: 'power3.out' }, at); }
  function cardIn(sel, at) { tl.fromTo(sel, { opacity: 0, y: 50, rotation: -3 }, { opacity: 1, y: 0, rotation: 0, duration: 0.3, ease: 'back.out(1.6)' }, at); }
  function cardOut(sel, end) { tl.to(sel, { opacity: 0, y: -30, duration: 0.14, ease: 'power2.in' }, end - 0.15); }
  function numIn(sel, at) { tl.fromTo(sel + ' .in', { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.25, ease: 'back.out(2)' }, at); }
  function check(sel, at) { checkWith(sel, at, '#2F6BFF', '#111216', '#FFE14D', '#111216'); }
  let flip = 0;
  const frame = (s, y, at) => tl.set('#cam, #bgv', { scale: s, y: y, transformOrigin: '50% 42%' }, at);
  function layout(L, a) {
    show('#bgC', a, L === 'C');
    tl.set('.headline .hl0', { color: L === 'C' ? '#111216' : '#ffffff', textShadow: L === 'C' ? 'none' : '0 3px 16px rgba(0,0,0,0.6)' }, a);
    if (L === 'A') frame(1.05, 60, a);
    if (L === 'B') { flip = 0; frame(1.3, -40, a); }
  }
  function cut(at, from, to) { if (to === 'C' || from === 'C') flash(at, 0.8); }
  function jump(at, L) { if (L !== 'C') { flip++; frame(L === 'A' ? (flip % 2 ? 1.15 : 1.05) : (flip % 2 ? 1.45 : 1.3), L === 'A' ? 60 : -40, at); } }
