  // ---- 解説リール motion
  const BLUR = (sel, at, d = 0.17, px = 14) => tl.fromTo(sel, { opacity: 0, filter: `blur(${px}px)` }, { opacity: 1, filter: 'blur(0px)', duration: d, ease: 'power2.out' }, at);
  function word(sel, at) { BLUR(sel, at); }
  function reveal(sel, at) { BLUR(sel, at, 0.2, 14); }
  function cardIn(sel, at) { tl.fromTo(sel, { opacity: 0, filter: 'blur(18px)', y: 24 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.25, ease: 'power2.out' }, at); }
  function cardOut(sel, end) { tl.to(sel, { x: -300, opacity: 0, filter: 'blur(22px)', duration: 0.15, ease: 'power2.in' }, end - 0.16); }
  function numIn(sel, at) { tl.fromTo(sel + ' .in', { opacity: 0, filter: 'blur(16px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.22, ease: 'power2.out' }, at); }
  function check(sel, at) { checkWith(sel, at, '#2BD46A', '#FFFFFF', '#F2D94E', '#14161E'); }
  let flip = 0;
  function layout(L, a) {
    show('#bgA', a, L === 'A'); show('#bgB', a, L === 'B'); show('#bgC', a, L === 'C'); show('#over', a, L === 'B');
    if (L === 'A') tl.set('#cam', { scale: 1.0, y: 540 }, a);
    if (L === 'B') { flip = 0; tl.set('#cam', { scale: 1.48, y: -130 }, a); }
  }
  function cut(at, from, to, i) {
    if (to === 'C' && i % 3 === 1) flash(at);
    else if (to === 'C') glitch(at);
    else if (from === 'C' && i % 4 === 0) flash(at);
  }
  function jump(at, L) { if (L === 'B') { flip++; tl.set('#cam', { scale: flip % 2 ? 1.68 : 1.48, y: -130 }, at); } }
