import fs from 'node:fs';
import { NATIVE, CONVERT } from '../electron/formats.js';
const nsh = [...fs.readFileSync('build/associate.nsh', 'utf8').matchAll(/insertmacro \$\{M\} (\S+)/g)].map((m) => m[1]).sort().join();
if (nsh !== [...NATIVE, ...CONVERT].sort().join()) { console.error('build/associate.nsh and electron/formats.js list different formats'); process.exit(1); }
