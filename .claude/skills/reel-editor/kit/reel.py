#!/usr/bin/env python3
"""reel-editor kit: edit a talking-head video into a vertical reel in one of several edit patterns (presets).

  python3 reel.py setup                                   check tools, install what is missing
  python3 reel.py prepare <video> <project> [--end S] [--no-trim] [--cutout]
                                                          cut pauses, upscale to 1080x1920, split audio, (cut out the person)
  python3 reel.py study <project>                         sheets of burned-in captions + a loudness timeline, for the transcript
  python3 reel.py cutout <project>                        cut the person out of the background (needed by the explainer preset)
  python3 reel.py build <project> --preset NAME           write <project>/edit/index.html from <project>/content.py
  python3 reel.py snap <project> --at 1,5.5,9             stills -> <project>/snaps/contact-sheet*.jpg
  python3 reel.py render <project> [--name NAME] [--start S --end S]   <project>/renders/<NAME>.mp4 (a span = preview)

Presets: explainer, variety, recruit, cinema (see presets/*.json).
"""
import json, os, re, shutil, subprocess, sys, html
KIT = os.path.dirname(os.path.abspath(__file__))
HF = 'hyperframes@0.9.40'
HF_ENV = dict(os.environ, npm_config_before='2026-11-13T00:45:00Z', HYPERFRAMES_SKIP_SKILLS='1', HYPERFRAMES_NO_TELEMETRY='1')
SEG_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite'
W, H, FPS = 1080, 1920, 30


def die(msg): print('✋ ' + msg); sys.exit(1)
def run(cmd, **kw): return subprocess.run(cmd, check=True, **kw)
def opt(args, name, default=None):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default
def flag(args, name):
    if name in args: args.remove(name); return True
    return False


# ---------------------------------------------------------------- setup
def setup(args):
    ok = True
    for tool in ['ffmpeg', 'ffprobe', 'node', 'npx']:
        if not shutil.which(tool): print(f'❌ {tool} がありません'); ok = False
        else: print(f'✅ {tool}')
    try:
        import numpy, cv2  # noqa
        print('✅ numpy / opencv')
    except ImportError:
        print('… numpy / opencv を入れます'); run([sys.executable, '-m', 'pip', 'install', '-q', 'numpy', 'opencv-python-headless'])
    r = subprocess.run(['npx', '-y', HF, 'doctor', '--json'], env=HF_ENV, capture_output=True, text=True)
    if r.returncode != 0 or '"ok"' not in r.stdout.replace(' ', ''):
        subprocess.run(['npx', '-y', HF, 'browser', 'ensure'], env=HF_ENV)
    print('✅ HyperFrames', HF.split('@')[1])
    if not ok: die('足りないツールを入れてからもう一度。')
    print('準備OK')


def setup_cutout():
    try:
        import mediapipe  # noqa
    except ImportError:
        run([sys.executable, '-m', 'pip', 'install', '-q', 'mediapipe'])
    if subprocess.run(['ldconfig', '-p'], capture_output=True, text=True).stdout.find('libEGL.so.1') < 0 and shutil.which('apt-get'):
        subprocess.run('apt-get install -y -q libegl1 libgles2 >/dev/null 2>&1 || (apt-get update -q >/dev/null 2>&1 && apt-get install -y -q libegl1 libgles2 >/dev/null 2>&1)', shell=True)
    model = os.path.join(KIT, 'cache', 'selfie_multiclass.tflite')
    if not os.path.exists(model):
        os.makedirs(os.path.dirname(model), exist_ok=True)
        run(['curl', '-sS', '-o', model, SEG_MODEL_URL])
    return model


# ---------------------------------------------------------------- prepare
def probe_duration(path):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.strip())

def silences(path, end):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-t', str(end), '-af', 'silencedetect=noise=-46dB:d=0.4', '-vn', '-f', 'null', '-'], capture_output=True, text=True)
    st = [float(x) for x in re.findall(r'silence_start: ([0-9.]+)', r.stderr)]
    en = [float(x) for x in re.findall(r'silence_end: ([0-9.]+)', r.stderr)]
    out = list(zip(st, en + [end] * (len(st) - len(en))))
    return out

def prepare(args):
    end = opt(args, '--end'); no_trim = flag(args, '--no-trim'); cut = flag(args, '--cutout')
    if len(args) < 2: die('使い方: reel.py prepare <動画> <プロジェクトフォルダ> [--end 秒] [--no-trim] [--cutout]')
    src, proj = os.path.abspath(args[0]), os.path.abspath(args[1])
    a = os.path.join(proj, 'edit', 'assets'); os.makedirs(os.path.join(a, 'fonts'), exist_ok=True)
    for d in ['renders', 'snaps', 'study']: os.makedirs(os.path.join(proj, d), exist_ok=True)
    shutil.copy(os.path.join(KIT, 'assets', 'gsap.min.js'), a)
    for f in os.listdir(os.path.join(KIT, 'assets', 'fonts')): shutil.copy(os.path.join(KIT, 'assets', 'fonts', f), os.path.join(a, 'fonts'))
    dur = probe_duration(src); end = float(end) if end else dur
    if no_trim:
        keep = [[0.0, end]]
    else:
        sil = [(s, e) for s, e in silences(src, end)]
        keep, t = [], 0.0
        for s, e in sil:
            if s - t > 0.15: keep.append([max(0.0, t - 0.10) if t > 0 else 0.0, min(end, s + 0.18)])
            t = e
        if end - t > 0.15: keep.append([max(0.0, t - 0.10), end])
    vf = f'scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},unsharp=5:5:0.7:5:5:0.0'
    parts = []
    for n, (s, e) in enumerate(keep):
        parts.append(f'[0:v]trim={s:.3f}:{e:.3f},setpts=PTS-STARTPTS,{vf}[v{n}];[0:a]atrim={s:.3f}:{e:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st={max(0, e - s - 0.04):.3f}:d=0.04[a{n}]')
    parts.append(''.join(f'[v{i}][a{i}]' for i in range(len(keep))) + f'concat=n={len(keep)}:v=1:a=1[v][a]')
    print(f'… 間をカットして整えています（{len(keep)}区間）')
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-filter_complex', ';'.join(parts), '-map', '[v]', '-map', '[a]', '-r', str(FPS),
         '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', os.path.join(a, 'body.mp4')])
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', os.path.join(a, 'body.mp4'), '-vn', '-c:a', 'copy', os.path.join(a, 'body.m4a')])
    segs, acc = [], 0.0
    for s, e in keep: segs.append({'s': round(s, 3), 'e': round(e, 3), 'at': round(acc, 3)}); acc += e - s
    total = round(probe_duration(os.path.join(a, 'body.mp4')), 3)
    json.dump({'source': src, 'segs': segs, 'total': total}, open(os.path.join(proj, 'map.json'), 'w'), indent=1)
    print(f'✅ {dur:.1f}秒 → {total:.1f}秒')
    if cut: cutout([proj])


def cutout(args):
    proj = os.path.abspath(args[0]); model = setup_cutout()
    a = os.path.join(proj, 'edit', 'assets')
    print('… 人物を切り抜いています（数分かかります）')
    r = subprocess.run([sys.executable, '-I', os.path.join(KIT, 'cutout.py'), model, os.path.join(a, 'body.mp4'), os.path.join(a, 'person.webm')], capture_output=True, text=True)
    if r.returncode != 0: print(r.stderr[-2000:]); die('切り抜きに失敗しました')
    print('✅ person.webm')


# ---------------------------------------------------------------- study (transcript helpers)
def study(args):
    proj = os.path.abspath(args[0]); M = json.load(open(os.path.join(proj, 'map.json'))); src = M['source']
    out = os.path.join(proj, 'study'); os.makedirs(out, exist_ok=True)
    import numpy as np
    from PIL import Image, ImageDraw
    w = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.split()[0])
    h = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=height', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.split()[0])
    sh = max(24, int(h * 0.12)) // 2 * 2; y0 = h - sh     # even height: ffmpeg rounds odd crops and the frames would misalign
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', src, '-vf', f'fps=10,crop={w}:{sh}:0:{y0},format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
    fr = np.frombuffer(raw, np.uint8); n = len(fr) // (w * sh); fr = fr[:n * w * sh].reshape(n, sh, w)
    m = fr > 225
    # white text has a dark outline; a white zipper or shirt does not -> keep bright pixels that have dark pixels nearby
    import cv2
    dark = np.stack([cv2.dilate((f < 70).astype(np.uint8), np.ones((7, 7), np.uint8)) for f in fr]).astype(bool)
    m = m & dark
    m[:, :, int(w * 0.46):int(w * 0.54)] = False          # a zipper or tie down the middle moves every frame; leave it out
    cnt = m.sum((1, 2)); segs = []; cur = None; ref = None
    for i in range(n):
        if cnt[i] <= 40:
            if cur: segs.append(cur); cur = None
            continue
        if cur is None: cur = [i, i]; ref = m[i]; continue
        inter = (m[i] & ref).sum(); uni = (m[i] | ref).sum()
        if inter / max(uni, 1) < 0.45: segs.append(cur); cur = [i, i]; ref = m[i]
        else: cur[1] = i
    if cur: segs.append(cur)
    segs = [s for s in segs if s[1] - s[0] >= 1]
    per = 20
    for p in range(0, len(segs), per):
        ch = segs[p:p + per]; sc = 2 if w < 700 else 1
        img = Image.new('L', (w * sc + 170, len(ch) * sh * sc), 0); d = ImageDraw.Draw(img)
        for j, (a, b) in enumerate(ch):
            im = Image.fromarray(fr[(a + b) // 2]).resize((w * sc, sh * sc)); img.paste(im, (170, j * sh * sc))
            d.text((5, j * sh * sc + sh * sc // 2 - 6), f'{a / 10:.1f}-{(b + 1) / 10:.1f}s', fill=255)
        img.save(os.path.join(out, f'captions_{p // per:02d}.png'))
    print(f'✅ 焼き込み字幕らしき区間 {len(segs)} 個 → study/captions_*.png（元動画の秒）')
    a = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', src, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
    x = np.frombuffer(a, np.int16).astype(float); k = 1600; r = np.sqrt((x[:len(x) // k * k].reshape(-1, k) ** 2).mean(1)); db = 20 * np.log10(r + 1)
    s = ''.join(' ' if v < 20 else '.' if v < 45 else ':' if v < 55 else '#' for v in db)
    with open(os.path.join(out, 'loudness.txt'), 'w') as f:
        for i in range(0, len(s), 100): f.write(f'{i / 10:7.1f} |{s[i:i + 100]}|\n')
    print('✅ study/loudness.txt（0.1秒刻みの声の大きさ、元動画の秒）')


# ---------------------------------------------------------------- build
def load_content(proj):
    ns = {}
    exec(compile(open(os.path.join(proj, 'content.py'), encoding='utf-8').read(), 'content.py', 'exec'), ns)
    return ns

def fmt(t):
    t = html.escape(t)
    t = re.sub(r'\*(.+?)\*', r'<span class="g">\1</span>', t)
    t = re.sub(r'_(.+?)_', r'<span class="bl">\1</span>', t)
    return t

def build(args):
    preset = opt(args, '--preset', 'explainer'); proj = os.path.abspath(args[0])
    P = json.load(open(os.path.join(KIT, 'presets', preset + '.json'), encoding='utf-8'))
    M = json.load(open(os.path.join(proj, 'map.json'))); SEGS, TOTAL = M['segs'], M['total']
    C = load_content(proj)
    if P.get('cutout') and not os.path.exists(os.path.join(proj, 'edit', 'assets', 'person.webm')):
        die(f'「{P["name"]}」は人物の切り抜きを使います。先に: reel.py cutout {proj}')

    def m(t):
        for s in SEGS:
            if t < s['s']: return s['at']
            if t <= s['e']: return round(s['at'] + t - s['s'], 3)
        return TOTAL

    raw = [(m(a), L) for a, b, L in C['SCENES']]
    st = []
    for i, (a, L) in enumerate(raw):
        a = 0.0 if i == 0 else st[-1][1]
        b = raw[i + 1][0] if i + 1 < len(raw) else TOTAL
        st.append((round(a, 3), round(b, 3), L))
    clips, tw = [], []
    def clip(id_, a, b, inner, z=6, track=2):
        clips.append(f'<div id="{id_}" class="clip" data-start="{a:.3f}" data-duration="{max(0.05, b - a):.3f}" data-track-index="{track}" style="z-index:{z}">{inner}</div>')

    for k, (si, kind, words) in enumerate(C['CAPS']):
        nxt = [c for c in C['CAPS'][k + 1:] if c[0] == si]
        end = min(m(nxt[0][2][0][0]) - 0.02 if nxt else st[si][1], st[si][1])
        times = [max(st[si][0], m(t) - 0.02) for t, _ in words]
        for j in range(len(words)):
            a = times[j]; b = times[j + 1] if j + 1 < len(words) else end
            if b - a < 0.04: continue
            spans = ''.join(f'<span class="w{" new" if i == j else ""}">{fmt(t)}</span>' for i, (_, t) in enumerate(words[:j + 1]))
            clip(f'cap{k}_{j}', a, b, f'<div class="in cap {kind}">{spans}</div>', z=7, track=3)
            tw.append(f"word('#cap{k}_{j} .new', {a + 0.02:.3f}, {j});")

    for i, (a, b, L) in enumerate(st):
        tw.append(f"layout('{L}', {a:.3f}, {b:.3f}, {i});")
        if i: tw.append(f"cut({a:.3f}, '{st[i - 1][2]}', '{L}', {i});")
    for s in SEGS[1:]:
        t = s['at']; L = [x for x in st if x[0] <= t < x[1]]
        if L and abs(t - L[0][0]) > 0.05: tw.append(f"jump({t:.3f}, '{L[0][2]}');")

    def S(i): return st[i]
    skip = set(P.get('skip', []))
    elements = [e for e in C.get('ELEMENTS', []) if e['type'] not in skip] + C.get('EXTRAS', {}).get(preset, [])
    for n, el in enumerate(elements):
        ty = el['type']; eid = f'el{n}'
        if el.get('whole'): a, b = 0.0, TOTAL
        elif 'scenes' in el: a, b = st[el['scenes'][0]][0], st[el['scenes'][1]][1]
        else: a, b, _ = S(el['scene'])
        if 'from' in el: a = max(a, m(el['from']) - 0.02)
        if 'until' in el: b = min(b, m(el['until']))     # 'to' is a number's target value, so the end time is 'until'
        Z = 2 if (el.get('layer') == 'back' or ty in P.get('back', [])) else 6
        def clip(id_, a, b, inner, z=None, track=2, _c=clip, _Z=Z): _c(id_, a, b, inner, z=_Z if z is None else z, track=track)
        if ty == 'list':
            rows = ''.join(f'<div class="row"><span class="ic"></span><span class="nm">{html.escape(x)}</span><span class="tg">{html.escape(y)}</span><span class="ar">{html.escape(z)}</span></div>' for x, y, z in el['rows'])
            clip(eid, a, b, f'<div class="in card"><div class="bar"><span class="dot"></span>{html.escape(el["title"])}<span class="sm">{html.escape(el.get("meta", ""))}</span></div><div class="scroll"><div class="list">{rows}</div></div></div>')
            tw.append(f"cardIn('#{eid} .in', {a:.3f}); tl.fromTo('#{eid} .list', {{y: 0}}, {{y: -{60 * max(0, len(el['rows']) - 5)}, duration: {b - a:.3f}, ease: 'none'}}, {a:.3f}); cardOut('#{eid} .in', {b:.3f});")
        elif ty == 'bars':
            inner = ''.join(f'<div class="trow {c}"><div class="tl"><span>{html.escape(x)}</span><span>{html.escape(y)}</span></div><div class="track"><div class="fill" style="width:{w}%"></div></div><div class="hrs">{html.escape(h)}</div></div>' for x, y, w, h, c in el['bars'])
            clip(eid, a, b, f'<div class="in card tcard"><div class="bar"><span class="dot"></span>{html.escape(el["title"])}</div>{inner}</div>')
            tw.append(f"cardIn('#{eid} .in', {a:.3f}); cardOut('#{eid} .in', {b:.3f}); tl.fromTo('#{eid} .trow.live .fill', {{scaleX: 0}}, {{scaleX: 1, duration: 1.2, ease: 'power2.inOut'}}, {a + 0.5:.3f});")
        elif ty == 'number':
            at = m(el['at']) if 'at' in el else a
            unit = f'<span class="u">{html.escape(el["unit"])}</span>' if el.get('unit') else ''
            sub = f'<div class="subl">{el["sub"]}</div>' if el.get('sub') else ''
            pre, suf = el.get('prefix', ''), el.get('suffix', '')
            clip(eid, a, b, f'<div class="in numwrap"><div class="lbl">{html.escape(el.get("label", ""))}</div><div class="big {el.get("tone", "cy")}"><span class="v">{pre}{el["to"]}{suf}</span>{unit}</div>{sub}</div>')
            tw.append(f"numIn('#{eid}', {at:.3f}); count('#{eid} .v', {el.get('from', 0)}, {el['to']}, {at + 0.12:.3f}, {el.get('dur', 0.9)}, v => '{pre}' + Math.round(v).toLocaleString('en-US') + '{suf}');")
        elif ty == 'compare':
            rows = ''.join(f'<div class="crow"><div class="cl">{html.escape(lbl)}</div><div class="cv {tone}"><span class="v{j}">{pre}{val:,}</span></div></div>' for j, (lbl, val, pre, t, tone) in enumerate(el['rows']))
            clip(eid, a, b, f'<div class="in cmpwrap">{rows}</div>')
            tw.append(f"numIn('#{eid}', {a:.3f});")
            for j, (lbl, val, pre, t, tone) in enumerate(el['rows']):
                at = m(t) if t else a + 0.1
                if j: tw.append(f"tl.fromTo('#{eid} .crow:nth-child({j + 1})', {{opacity: 0, y: 30}}, {{opacity: 1, y: 0, duration: 0.25, ease: 'power3.out'}}, {at - 0.1:.3f});")
                tw.append(f"count('#{eid} .v{j}', 0, {val}, {at:.3f}, 0.9, v => '{pre}' + Math.round(v).toLocaleString('en-US'));")
        elif ty == 'checklist':
            ih = ''; items = el['items']
            for q, it in enumerate(items):
                name, t = it[0], it[1]; hl = len(it) > 2 and it[2]
                if t is None: ih += f'<div class="sec">{html.escape(name)}<span class="car">⌃</span></div>'
                else: ih += f'<div class="it{" hl" if hl else ""}" id="{eid}i{q}"><span>{html.escape(name)}</span><span class="ck"><span class="ckm">✓</span></span></div>'
            clip(eid, a, b, f'<div class="in card ccard"><div class="bar"><span class="dot"></span>{html.escape(el["title"])}<span class="pct"><span class="pv">0</span>%</span></div><div class="pbar"><div class="pf"></div></div><div class="scroll2"><div class="list2">{ih}</div></div></div>')
            tw.append(f"tl.set('#{eid} .pf', {{scaleX: 0}}, 0); cardIn('#{eid} .in', {a:.3f}); cardOut('#{eid} .in', {b:.3f});")
            ck = [(q, it[1]) for q, it in enumerate(items) if it[1] is not None]
            for k2, (q, t) in enumerate(ck):
                tt = m(t) + 0.15
                tw.append(f"check('#{eid}i{q}', {tt:.3f}); tl.to('#{eid} .pf', {{scaleX: {(k2 + 1) / len(ck):.3f}, duration: 0.3, ease: 'power2.out'}}, {tt:.3f}); tl.set('#{eid} .pv', {{textContent: '{round(100 * (k2 + 1) / len(ck))}'}}, {tt:.3f});")
            if el.get('scroll_at'): tw.append(f"tl.to('#{eid} .list2', {{y: -{el.get('scroll_by', 350)}, duration: 0.6, ease: 'power2.inOut'}}, {m(el['scroll_at']):.3f});")
        elif ty == 'neq':
            T = el['times']
            clip(eid, a, b, f'<div class="in neqwrap"><div class="nk">{html.escape(el["kicker"])}</div><div class="nl">{html.escape(el["a"])}</div><div class="eq"><span class="e1">＝</span><span class="e2">≠</span></div><div class="nl">{html.escape(el["b"])}</div><div class="nn">{html.escape(el["tail"])}</div></div>')
            for sel, key in [('.nk', 'kicker'), ('.nl:nth-of-type(2)', 'a'), ('.eq', 'eq'), ('.nl:nth-of-type(4)', 'b'), ('.nn', 'tail')]:
                tw.append(f"reveal('#{eid} {sel}', {m(T[key]):.3f});")
            tw.append(f"tl.fromTo('#{eid} .e1', {{opacity: 1}}, {{opacity: 0, duration: 0.12, immediateRender: false}}, {m(T['tail']):.3f}); tl.fromTo('#{eid} .e2', {{opacity: 0, scale: 1.6}}, {{opacity: 1, scale: 1, duration: 0.2, ease: 'back.out(2)'}}, {m(T['tail']):.3f});")
        elif ty == 'brand':
            at = m(el['at']) if 'at' in el else a
            clip(eid, a, b, f'<div class="in card bcard"><div class="logo">{el["logo_html"]}</div><div class="bsub">{html.escape(el.get("sub", ""))}</div><div class="bfoot">{html.escape(el.get("foot", ""))}</div></div>')
            tw.append(f"cardIn('#{eid} .in', {at:.3f});")
        elif ty == 'pill':
            at = m(el['at'])
            clip(eid, at, b, f'<div class="in pill {el.get("side", "left")} {el.get("tone", "dark")}">{html.escape(el["text"])}</div>', track=4 + n % 3)
            tw.append(f"reveal('#{eid} .in', {at:.3f});")
        elif ty == 'headline':
            lines = ''.join(f'<span class="hl{i}">{fmt(t)}</span>' for i, t in enumerate(el['lines']))
            clip(eid, a, b, f'<div class="in headline">{lines}</div>', z=8, track=6)
            tw.append(f"reveal('#{eid} .in', {a + 0.05:.3f});")
        elif ty == 'chapter':
            clip(eid, a, b, f'<div class="in chapter"><span class="cn">{html.escape(el["num"])}</span><span class="ct">{html.escape(el["title"])}</span></div>', z=8, track=6)
            tw.append(f"reveal('#{eid} .in', {a + 0.05:.3f});")
        elif ty == 'tier':
            tiers = el.get('tiers', ['S', 'A', 'B', 'C', 'D'])
            rows = ''.join(f'<div class="trw t{i}"><div class="tk">{t}</div><div class="tc" id="{eid}r{t}"></div></div>' for i, t in enumerate(tiers))
            items = ''.join(f'<div class="ti" id="{eid}i{q}">{html.escape(name)}</div>' for q, (name, tr, t) in enumerate(el['items']))
            clip(eid, a, b, f'<div class="in tierwrap"><div class="tboard">{rows}</div><div class="tpool">{items}</div></div>')
            tw.append(f"cardIn('#{eid} .in', {a:.3f});")
            for q, (name, tr, t) in enumerate(el['items']):
                tw.append(f"tierDrop('#{eid}i{q}', '#{eid}r{tr}', {m(t):.3f}, {q});")
        elif ty == 'float':
            cards = ''
            for q, c in enumerate(el['cards']):
                img = f'<img src="{html.escape(c["img"])}">' if c.get('img') else f'<div class="fc-t">{fmt(c.get("text", ""))}</div><div class="fc-s">{html.escape(c.get("sub", ""))}</div>'
                cards += f'<div class="fc" style="left:{c["x"]}px;top:{c["y"]}px;width:{c.get("w", 220)}px;--hue:{c.get("hue", 220)}" data-r="{c.get("r", 0)}" data-ry="{c.get("ry", 0)}">{img}</div>'
            clip(eid, a, b, f'<div class="in floatwrap">{cards}</div>')
            tw.append(f"floatIn('#{eid}', {a:.3f}, {b:.3f});")
        elif ty == 'grid':
            tiles = ''
            for c in el['tiles']:
                inner = f'<img src="{html.escape(c["img"])}">' if c.get('img') else f'<div class="gt-t">{fmt(c.get("text", ""))}</div><div class="gt-s">{html.escape(c.get("sub", ""))}</div>'
                tiles += f'<div class="gt {c.get("tone", "")}">{inner}</div>'
            clip(eid, a, b, f'<div class="in gridwrap">{tiles}</div>', z=4)
            tw.append(f"gridIn('#{eid}', {a:.3f});")
        elif ty == 'profile':
            at = m(el['at']) if 'at' in el else a
            clip(eid, at, b, f'<div class="in profile"><div class="pav">{html.escape(el.get("initial", "G"))}</div><div class="pmeta"><div class="pn">{html.escape(el["name"])}</div><div class="ph">{html.escape(el.get("handle", ""))}</div><div class="ps">{html.escape(el.get("sub", ""))}</div></div><div class="pbtn"><span class="b1">{html.escape(el.get("button", "フォロー"))}</span><span class="b2">{html.escape(el.get("done", "フォロー中"))}</span></div></div>', z=8, track=6)
            tw.append(f"reveal('#{eid} .in', {at:.3f}); press('#{eid}', {(m(el['press']) if el.get('press') else at + 1.2):.3f});")
        else:
            die(f'知らない要素: {ty}')

    base = open(os.path.join(KIT, 'base.html'), encoding='utf-8').read()
    css = open(os.path.join(KIT, 'common.css'), encoding='utf-8').read() + '\n' + open(os.path.join(KIT, 'presets', preset + '.css'), encoding='utf-8').read()
    js = open(os.path.join(KIT, 'common.js'), encoding='utf-8').read() + '\n' + open(os.path.join(KIT, 'presets', preset + '.js'), encoding='utf-8').read()
    video = 'assets/person.webm' if P.get('cutout') else 'assets/body.mp4'
    bgv = (f'<div id="bgv" class="full"><video id="bgvid" class="clip" src="assets/body.mp4" data-start="0" data-duration="{TOTAL:.3f}" data-track-index="10" muted playsinline></video></div>' if P.get('bgvideo') else '')
    out = (base.replace('{{BGVIDEO}}', bgv).replace('{{CSS}}', css).replace('{{PRESET_JS}}', js).replace('{{VIDEO}}', video).replace('{{PRESET}}', preset)
           .replace('{{DURATION}}', f'{TOTAL:.3f}').replace('{{CLIPS}}', '\n  '.join(clips)).replace('{{TWEENS}}', '\n  '.join(tw)))
    open(os.path.join(proj, 'edit', 'index.html'), 'w', encoding='utf-8').write(out)
    lint = subprocess.run(['npx', '-y', HF, 'lint', os.path.join(proj, 'edit')], env=HF_ENV, capture_output=True, text=True)
    errs = [l for l in lint.stdout.splitlines() if '✗' in l]
    for l in errs: print(l)
    print(f'✅ edit/index.html（{P["name"]}、{TOTAL:.1f}秒、場面{len(st)}）' + ('' if not errs else f' ⚠ lintエラー{len(errs)}件'))


# ---------------------------------------------------------------- snap / render
def snap(args):
    at = opt(args, '--at', '1,5,10'); proj = os.path.abspath(args[0]); out = os.path.join(proj, 'snaps')
    shutil.rmtree(out, ignore_errors=True)
    r = subprocess.run(['npx', '-y', HF, 'snapshot', os.path.join(proj, 'edit'), '--output', out, '--at', at, '--no-end'], env=HF_ENV, capture_output=True, text=True)
    if r.returncode != 0: print(r.stdout[-1500:], r.stderr[-1500:]); die('スナップに失敗')
    print('✅ ' + ', '.join(sorted(f for f in os.listdir(out) if f.startswith('contact'))) + ' in snaps/')

def render(args):
    name = opt(args, '--name', 'reel'); start = opt(args, '--start'); end = opt(args, '--end'); proj = os.path.abspath(args[0])
    out = os.path.join(proj, 'renders', name + '.mp4')
    span = (['--start', start] if start else []) + (['--end', end] if end else [])
    # a span of a cut-out (alpha) video overflows HyperFrames' plan-size cap: render it all, then trim
    alpha = 'person.webm' in open(os.path.join(proj, 'edit', 'index.html'), encoding='utf-8').read()
    target = os.path.join(proj, 'renders', name + '.full.mp4') if (span and alpha) else out
    print('… 書き出し中（1分の動画で4〜7分）')
    r = subprocess.run(['npx', '-y', HF, 'render', os.path.join(proj, 'edit'), '--fps', str(FPS), '--quality', 'high', '--output', target] + ([] if alpha else span), env=HF_ENV, capture_output=True, text=True)
    if r.returncode != 0: print(r.stdout[-2000:], r.stderr[-2000:]); die('書き出しに失敗')
    if target != out:
        cut = (['-ss', start] if start else []) + (['-to', end] if end else [])
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', target] + cut + ['-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', out])
        os.remove(target)
    print(f'✅ {out}（{probe_duration(out):.1f}秒）')


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a[0] in ('-h', '--help'): print(__doc__); sys.exit(0)
    cmd = {'setup': setup, 'prepare': prepare, 'study': study, 'cutout': cutout, 'build': build, 'snap': snap, 'render': render}.get(a[0])
    if not cmd: die('コマンド: setup / prepare / study / cutout / build / snap / render')
    cmd(a[1:])
