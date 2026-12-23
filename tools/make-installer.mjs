// Turns release/win-unpacked into the Windows Setup file. Works on Windows and Linux; needs NSIS (makensis).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const exe = [process.env.MAKENSIS, 'C:\\Program Files (x86)\\NSIS\\makensis.exe', 'C:\\Program Files\\NSIS\\makensis.exe', '/usr/bin/makensis'].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error('NSIS is not installed (makensis not found)');
const abs = (p) => path.resolve(p);
execFileSync(exe, ['-V2', '-NOCD', `-DVERSION=${version}`, `-DSEP=${path.sep}`, `-DASSOC=${abs('build/associate.nsh')}`, `-DSRC=${abs('release/win-unpacked')}`, `-DOUT=${abs(`release/Infinity-Player-${version}-Setup.exe`)}`, `-DICO=${abs('build/icon.ico')}`, abs('build/installer.nsi')], { stdio: 'inherit' });
