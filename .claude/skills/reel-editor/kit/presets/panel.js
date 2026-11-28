  // ---- 解説パネル motion
  function word(sel, at) { tl.fromTo(sel, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.14, ease: 'power2.out' }, at); }
  function reveal(sel, at) { tl.fromTo(sel, { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power3.out' }, at); }
  function cardIn(sel, at) { tl.fromTo(sel, { opacity: 0, y: 30, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'power3.out' }, at); }
  function cardOut(sel, end) { tl.to(sel, { opacity: 0, duration: 0.14 }, end - 0.15); }
  function numIn(sel, at) { tl.fromTo(sel + ' .in', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, at); }
  function check(sel, at) { checkWith(sel, at, '#E8873A', '#FFFFFF', '#E8873A', '#111111'); }
  let flip = 0;
  const WIN = 'inset(12% 3% 40% 3% round 34px)';
  function layout(L, a) { flip = 0; tl.set('#cam', { clipPath: WIN, scale: 0.92, y: 760 }, a); }
  function cut(at, from, to) { }
  function jump(at) { flip++; tl.set('#cam', { scale: flip % 2 ? 0.98 : 0.92, y: flip % 2 ? 740 : 760 }, at); }
