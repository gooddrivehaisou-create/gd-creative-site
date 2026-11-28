  // ---- 画像グリッド motion
  function word(sel, at) { tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.1, ease: 'none' }, at); }
  function reveal(sel, at) { tl.fromTo(sel, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out' }, at); }
  function cardIn(sel, at) { tl.fromTo(sel, { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power3.out' }, at); }
  function cardOut(sel, end) { tl.to(sel, { opacity: 0, duration: 0.12 }, end - 0.13); }
  function numIn(sel, at) { reveal(sel + ' .in', at); }
  function check(sel, at) { checkWith(sel, at, '#FFE14D', '#FFFFFF', '#FFE14D', '#111111'); }
  let flip = 0;
  const FULL = 'inset(0% 0% 0% 0% round 0px)', WIN = 'inset(14% 20% 30% 20% round 42px)';
  function layout(L, a) {
    if (L === 'C') { tl.set('#cam', { clipPath: WIN, scale: 0.62, y: 160, zIndex: 6 }, a); tl.set('#over', { opacity: 0 }, a); }
    else { flip = 0; tl.set('#cam', { clipPath: FULL, scale: L === 'A' ? 1.15 : 1.3, y: L === 'A' ? 120 : -60, zIndex: 3 }, a); tl.set('#over', { opacity: 1 }, a); }
  }
  function cut(at, from, to) { if (to === 'C') flash(at, 0.6); }
  function jump(at, L) { if (L === 'B') { flip++; tl.set('#cam', { scale: flip % 2 ? 1.48 : 1.3 }, at); } }
