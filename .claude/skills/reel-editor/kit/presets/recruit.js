  // ---- 求人・採用向け motion
  document.getElementById('deco').innerHTML = '<div class="badge"><i>GOOD DRIVE</i>ドライバー募集中</div>';
  function word(sel, at) { tl.fromTo(sel, { opacity: 0, y: 34 }, { opacity: 1, y: 0, duration: 0.2, ease: 'power3.out' }, at); }
  function reveal(sel, at) { tl.fromTo(sel, { opacity: 0, y: 34 }, { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out' }, at); }
  function cardIn(sel, at) { tl.fromTo(sel, { opacity: 0, y: -60 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, at); }
  function cardOut(sel, end) { tl.to(sel, { opacity: 0, y: -40, duration: 0.14, ease: 'power2.in' }, end - 0.15); }
  function numIn(sel, at) { tl.fromTo(sel + ' .in', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power3.out' }, at); }
  function check(sel, at) { checkWith(sel, at, '#FFD400', '#0F1E4A', '#FFD400', '#0F1E4A'); }
  let flip = 0;
  function layout(L, a) {
    show('#bgA', a, L === 'A'); show('#bgC', a, L === 'C'); show('#over', a, L === 'B'); show('#deco', a, L !== 'C');
    if (L === 'A') tl.set('#cam', { scale: 0.82, y: 300 }, a);
    if (L === 'B') { flip = 0; tl.set('#cam', { scale: 1.22, y: -40 }, a); }
  }
  function cut(at, from, to, i) { if (to === 'C') flash(at, 0.7); }
  function jump(at, L) {
    flip++;
    if (L === 'B') tl.set('#cam', { scale: flip % 2 ? 1.38 : 1.22, y: -40 }, at);
    if (L === 'A') tl.set('#cam', { scale: flip % 2 ? 0.88 : 0.82, y: 300 }, at);
  }
