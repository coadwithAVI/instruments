import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { makeStandalone } from './standalone-html.mjs';

const html = makeStandalone(await readFile('dist/index.html', 'utf8'));
await mkdir('standalone', { recursive: true });
await mkdir('downloads', { recursive: true });
await writeFile('dist/index.html', html);
await writeFile('standalone/Hands-On-Instruments.html', html);
await copyFile('standalone/Hands-On-Instruments.html', 'downloads/Hands-On-Instruments.html');
console.log('Classic inline app: standalone/Hands-On-Instruments.html');
console.log('Download attachment: downloads/Hands-On-Instruments.html');
console.log('Offline: instruments, loops, project files and WAV. Camera tracking: internet required.');
