// Joins everything in src into one file you can open by double clicking: index.html
import { readFileSync as rd, writeFileSync as wr, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const S = new URL('./src/', import.meta.url), t = f => rd(new URL(f, S), 'utf8'), b64 = f => rd(new URL('assets/' + f, S)).toString('base64');
const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122', EXT = 'U+0100-02BA,U+1E00-1E9F';
const face = (n, f, r, w) => `@font-face{font-family:"${n}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64(f)}) format("woff2");unicode-range:${r}}`;
const fonts = face('Young Serif', 'young-serif-latin-400-normal.woff2', LAT, 400) + face('Young Serif', 'young-serif-latin-ext-400-normal.woff2', EXT, 400) + face('Figtree', 'figtree-latin-wght-normal.woff2', LAT, '300 900') + face('Figtree', 'figtree-latin-ext-wght-normal.woff2', EXT, '300 900');
const samples = 'const SAMPLES=' + JSON.stringify(Object.fromEntries(readdirSync(new URL('assets/samples/', S)).map(f => [parseInt(f), b64('samples/' + f)]))) + ';';
const js = ['glyphs.js', 'music.js', 'songs.js', 'listen.js', 'arrange.js', 'engrave.js', 'sound.js', 'capture.js', 'hand.js', 'metro.js', 'signs.js', 'app.js', 'place.js'].map(t).join('\n');
const parts = { '/*SCRIBE*/': t('vendor/transcriber.js'), '/*STYLE*/': fonts + t('style.css'), '/*SCRIPT*/': samples + '\n' + js, '/*LINKS*/': '<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-192.png">' };
let html = t('shell.html'); for (const [k, v] of Object.entries(parts)) html = html.replace(k, () => v);
wr(new URL('./index.html', import.meta.url), html);
const v = createHash('sha256').update(html).digest('hex').slice(0, 10);
wr(new URL('./sw.js', import.meta.url), `// Made by build.mjs. Keeps the app working with no internet.\nconst V='pianomate-${v}',F=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png'];\nself.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));\nself.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('pianomate-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));\nself.addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});\n`);
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB', v);
