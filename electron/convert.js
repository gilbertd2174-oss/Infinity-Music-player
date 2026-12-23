// Turns formats Chromium can't play into FLAC with the bundled FFmpeg. Results sit in a small cache that is emptied on each start.
import { app } from 'electron';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
const ffmpeg = () => app.isPackaged ? path.join(process.resourcesPath, 'ffmpeg', exe) : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'vendor', process.platform, exe);
const dir = () => path.join(app.getPath('userData'), 'converted');
const KEEP = 12, jobs = new Map();
export const clearConverted = () => fs.rm(dir(), { recursive: true, force: true }).catch(() => {});

export function convert(src, st) {
  const key = createHash('sha1').update(`${src}|${st.mtimeMs}|${st.size}`).digest('hex');
  if (jobs.has(key)) { const j = jobs.get(key); jobs.delete(key); jobs.set(key, j); return j; } // most recently used goes last
  const job = (async () => {
    await fs.mkdir(dir(), { recursive: true });
    const out = path.join(dir(), key + '.flac');
    const args = ['-nostdin', '-y', '-v', 'error', '-protocol_whitelist', 'file', '-i', `file:${src}`, '-map', '0:a:0', '-map_metadata', '-1', '-af', 'aformat=channel_layouts=stereo|mono', ...(/\.(dsf|dff)$/i.test(src) ? ['-ar', '96000'] : []), '-c:a', 'flac', '-compression_level', '0', '-sample_fmt', 's32', out];
    await new Promise((res, rej) => execFile(ffmpeg(), args, { windowsHide: true, timeout: 600000 }, (e, _o, err) => e ? rej(new Error(err || e.message)) : res()));
    return out;
  })();
  jobs.set(key, job); job.catch(() => jobs.delete(key));
  for (const old of [...jobs.keys()].slice(0, -KEEP)) { const j = jobs.get(old); jobs.delete(old); j.then((f) => fs.rm(f, { force: true })).catch(() => {}); }
  return job;
}
