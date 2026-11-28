  // ---- 奥行きUI motion
  function word(sel, at) { tl.fromTo(sel, { opacity: 0, filter: 'blur(8px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.14, ease: 'power2.out' }, at); }
  function reveal(sel, at) { tl.fromTo(sel, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, at); }
  function cardIn(sel, at) { tl.fromTo(sel, { opacity: 0, y: 120, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: 'power3.out' }, at); }
  function cardOut(sel, end) { tl.to(sel, { opacity: 0, y: -80, duration: 0.18, ease: 'power2.in' }, end - 0.19); }
  function numIn(sel, at) { tl.fromTo(sel + ' .in', { opacity: 0, y: 100 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, at); }
  function check(sel, at) { checkWith(sel, at, '#FF3D3D', '#FFFFFF', '#FF3D3D', '#FFFFFF'); }
  let flip = 0;
  const frame = (s, y, at) => tl.set('#cam, #bgv', { scale: s, y: y, transformOrigin: '50% 42%' }, at);
  function layout(L, a) {
    if (L === 'A') frame(1.25, 120, a);
    if (L === 'B') { flip = 0; frame(1.45, -60, a); }
    if (L === 'C') frame(1.15, 330, a);
    show('#bgv', a, L !== 'C'); show('#bgB', a, L === 'C');
  }
  function cut(at, from, to) { }
  function jump(at, L) { if (L === 'B') { flip++; frame(flip % 2 ? 1.62 : 1.45, -60, at); } }
