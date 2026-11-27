import sys, subprocess, numpy as np, mediapipe as mp, cv2
from mediapipe.tasks.python import vision, BaseOptions
model, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
limit = float(sys.argv[4]) if len(sys.argv) > 4 else None
W, H, FPS = 1080, 1920, 30
opt = vision.ImageSegmenterOptions(base_options=BaseOptions(model_asset_path=model), output_confidence_masks=True, running_mode=vision.RunningMode.VIDEO)
seg = vision.ImageSegmenter.create_from_options(opt)
rd = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-i', src] + (['-t', str(limit)] if limit else []) + ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
wr = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                       '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '24', '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1', '-auto-alt-ref', '0', out], stdin=subprocess.PIPE)
prev = None; i = 0
while True:
    buf = rd.stdout.read(W * H * 3)
    if len(buf) < W * H * 3: break
    rgb = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
    r = seg.segment_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)), int(i * 1000 / FPS))
    p = 1.0 - np.squeeze(r.confidence_masks[0].numpy_view())
    p = cv2.resize(p, (W, H)) if p.shape != (H, W) else p
    a = np.clip((p - 0.3) / 0.4, 0, 1)
    if prev is not None:
        d = np.abs(a - prev).mean()
        if d < 0.08: a = 0.65 * a + 0.35 * prev      # smooth flicker, but not across jump cuts
    prev = a
    af = cv2.GaussianBlur(a, (0, 0), 1.6)
    rgba = np.dstack([rgb, (af * 255).astype(np.uint8)])
    wr.stdin.write(rgba.tobytes()); i += 1
    if i % 300 == 0: print(i, flush=True)
wr.stdin.close(); wr.wait(); print('frames', i)
