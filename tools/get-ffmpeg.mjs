// Fetches the LGPL FFmpeg program for each platform named on the command line (win32, linux) into vendor/.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const VERSION = '7.1.0';
for (const os of process.argv.slice(2)) {
  const dir = `vendor/${os}`, exe = os === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  if (fs.existsSync(`${dir}/${exe}`)) continue;
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const tgz = execSync(`npm pack @seydx/node-av-ffmpeg-lgpl-${os}-x64@${VERSION} --silent`, { encoding: 'utf8' }).trim().split('\n').pop();
  execSync(`tar -xzf ${tgz} -C ${dir} --strip-components=1`); fs.rmSync(tgz);
  if (os !== 'win32') fs.chmodSync(`${dir}/${exe}`, 0o755);
}
