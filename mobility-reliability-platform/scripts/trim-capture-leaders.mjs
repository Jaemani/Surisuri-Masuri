import { readFile, writeFile, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
const out = resolve('artifacts/product-materials/2026-11-06');
for (const role of ['user', 'repairer', 'console']) {
  const path = join(out, `manifest-${role}.json`);
  const m = JSON.parse(await readFile(path, 'utf8'));
  const v = m.videos[0];
  if (v.leaderTrimSeconds !== undefined) continue;
  const input = join(out, v.file);
  const height = role === 'console' ? 27 : 104;
  const frames = execFileSync('ffmpeg', ['-v', 'error', '-i', input, '-t', '10', '-vf', `fps=10,scale=48:${height},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2e6 });
  const pixels = 48 * height;
  let streak = 0, first = -1;
  for (let frame = 0; frame < Math.floor(frames.length / pixels); frame++) {
    const data = frames.subarray(frame * pixels, (frame + 1) * pixels);
    let sum = 0, sq = 0;
    for (const y of data) { sum += y; sq += y * y; }
    const deviation = Math.sqrt(sq / pixels - (sum / pixels) ** 2);
    streak = deviation > 15 ? streak + 1 : 0;
    if (streak === 4) { first = (frame - 3) / 10; break; }
  }
  if (first < 0) throw new Error(`No stable visible app in ${role}`);
  const trim = +(first + .25).toFixed(2);
  const temp = join(out, 'videos', `${role}-trimmed.mp4`);
  execFileSync('ffmpeg', ['-y', '-ss', String(trim), '-i', join(out, 'raw', `${role}.webm`), '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', temp], { stdio: 'ignore' });
  await rename(temp, input);
  v.leaderTrimSeconds = trim;
  v.editing = 'Initial blank/loading leader removed only. No internal cuts.';
  await writeFile(path, JSON.stringify(m, null, 2));
  console.log(JSON.stringify({ role, leaderRemoved: trim }));
}
