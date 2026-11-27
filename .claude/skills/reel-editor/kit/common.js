  // ---- shared helpers. A preset file defines: layout(L, a, b, i), cut(at, fromL, toL, i), jump(at, L),
  //      word(sel, at, j), cardIn(sel, at), cardOut(sel, end), numIn(sel, at), reveal(sel, at), check(sel, at)
  function count(sel, from, to, at, dur, fmt, ease = 'power2.out') {
    const el = document.querySelector(sel), s = { v: from };
    el.textContent = fmt(from);
    tl.fromTo(s, { v: from }, { v: to, duration: dur, ease, onUpdate: () => { el.textContent = fmt(s.v); } }, at);
  }
  function flash(at, peak = 0.92) {
    tl.fromTo('#flash .in', { opacity: 0 }, { opacity: peak, duration: 0.066, ease: 'none', immediateRender: false }, at - 0.03);
    tl.to('#flash .in', { opacity: 0, duration: 0.14, ease: 'power1.out' }, at + 0.036);
  }
  function dip(at) {
    tl.fromTo('#flash .in', { opacity: 0 }, { opacity: 1, duration: 0.12, ease: 'power1.in', immediateRender: false }, at - 0.12);
    tl.to('#flash .in', { opacity: 0, duration: 0.25, ease: 'power1.out' }, at);
  }
  function glitch(at) {
    tl.set('#glitch .in', { opacity: 1, y: 0 }, at);
    tl.set('#glitch .in', { opacity: 0.8, y: -40 }, at + 0.034);
    tl.set('#glitch .in', { opacity: 0, y: 0 }, at + 0.1);
  }
  function shake(at) {
    tl.fromTo('#cam', { x: 0 }, { x: 14, duration: 0.04, yoyo: true, repeat: 3, ease: 'none', immediateRender: false }, at);
  }
  function show(sel, at, on) { tl.set(sel, { opacity: on ? 1 : 0 }, at); }
  function checkWith(sel, at, on, onText, hlBg, hlText) {
    tl.to(sel + ' .ck', { backgroundColor: on, borderColor: on, duration: 0.12 }, at);
    tl.to(sel + ' .ckm', { opacity: 1, duration: 0.12 }, at);
    if (document.querySelector(sel).classList.contains('hl')) tl.to(sel, { backgroundColor: hlBg, color: hlText, duration: 0.15 }, at);
    else tl.to(sel, { color: onText, duration: 0.12 }, at);
  }
