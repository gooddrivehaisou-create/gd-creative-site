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
  // ---- defaults for the newer parts (a preset may override any of them by defining it again)
  function tierDrop(item, row, at, q) {
    const it = document.querySelector(item), r = document.querySelector(row);
    if (!it || !r) return;
    r.appendChild(it);                                   // the item lives in its row; it is hidden until it drops
    tl.fromTo(item, { opacity: 0, y: -260, scale: 1.25 }, { opacity: 1, y: 0, scale: 1, duration: 0.32, ease: 'back.out(1.6)' }, at);
    tl.fromTo(row, { backgroundColor: 'rgba(255,255,255,0.18)' }, { backgroundColor: 'rgba(255,255,255,0)', duration: 0.5, ease: 'power1.out', immediateRender: false }, at + 0.2);
  }
  function floatIn(sel, a, b) {
    document.querySelectorAll(sel + ' .fc').forEach((c, i) => {
      const r = +c.dataset.r || 0, ry = +c.dataset.ry || 0;
      tl.fromTo(c, { opacity: 0, scale: 0.6, rotation: r, rotationY: ry, transformPerspective: 900, y: 60 },
                   { opacity: 1, scale: 1, rotation: r, rotationY: ry, transformPerspective: 900, y: 0, duration: 0.4, ease: 'back.out(1.5)' }, a + 0.06 * i);
      tl.to(c, { y: (i % 2 ? -1 : 1) * 22, rotation: r + (i % 2 ? 1.5 : -1.5), duration: Math.max(0.5, b - a - 0.5), ease: 'sine.inOut' }, a + 0.45 + 0.06 * i);
    });
  }
  function gridIn(sel, at) {
    document.querySelectorAll(sel + ' .gt').forEach((g, i) => {
      tl.fromTo(g, { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 0.22, ease: 'power3.out' }, at + 0.07 * i);
    });
  }
  function press(sel, at) {
    tl.fromTo(sel + ' .pbtn', { scale: 1 }, { scale: 0.86, duration: 0.08, yoyo: true, repeat: 1, ease: 'power2.out', immediateRender: false }, at);
    tl.set(sel + ' .b1', { opacity: 0 }, at + 0.08); tl.set(sel + ' .b2', { opacity: 1 }, at + 0.08);
  }
