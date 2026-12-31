/* A drawn hand, seen from above: fingers taper, the thumb comes out of the side, the little finger is short and thin. */
const FW = [0, 1.12, .98, 1, .96, .78];                                   /* how wide each finger is */
function limb(a, c, b, w0, w1) {                                          /* a tapered, gently curved finger with a round tip */
  const L = [], R = [], N = 14; let ang = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t, x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], dx = 2 * u * (c[0] - a[0]) + 2 * t * (b[0] - c[0]), dy = 2 * u * (c[1] - a[1]) + 2 * t * (b[1] - c[1]), l = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * Math.min(1, t * 1.25)) / 2;
    L.push([x - dy / l * w, y + dx / l * w]); R.unshift([x + dy / l * w, y - dx / l * w]); ang = Math.atan2(dy, dx);
  }
  const p = v => v[0].toFixed(1) + ' ' + v[1].toFixed(1), r = (w1 / 2).toFixed(1);
  return `M${L.map(p).join('L')}A${r} ${r} 0 0 0 ${p(R[0])}L${R.map(p).join('L')}Z`;
}
/* d: 1 right, -1 left. tip: [x, y] for fingers 1 to 5. y0 and e: where the knuckles area starts and how deep it is. on: fingers to use now */
function handArt({ d, tip, gap, y0, e, on, col, faint }) {
  const mean = (tip[2][0] + tip[3][0] + tip[4][0] + tip[5][0]) / 4, ks = gap * .86, th = gap * .78, F = [2, 3, 4, 5], K = {}, part = {};
  F.forEach(f => { K[f] = [mean + d * (f - 3.5) * ks, y0 + e * [0, 0, .4, .35, .4, .53][f]]; part[f] = limb([K[f][0], K[f][1] + th * .3], [(K[f][0] * 1.2 + tip[f][0] * .8) / 2, (K[f][1] + tip[f][1]) / 2], tip[f], th * FW[f] * 1.06, th * FW[f]); });
  const out = K[2][0] - d * th * .52, far = K[5][0] + d * th * .3, yb = y0 + e * 1.25, P = (x, y) => x.toFixed(1) + ' ' + y.toFixed(1);
  const palm = `M${P(out, K[2][1])}L${P(K[3][0], K[3][1])}L${P(far, K[5][1])}C${P(far + d * th * .12, y0 + e * .8)} ${P(far - d * th * .2, y0 + e)} ${P(far - d * th * .45, yb)}L${P(out + d * th * .3, yb)}C${P(out, y0 + e)} ${P(out, y0 + e * .7)} ${P(out, K[2][1])}Z`;
  part[1] = limb([K[2][0] + d * th * .15, y0 + e * 1.02], [tip[1][0] - d * gap * .12, y0 + e * .82], tip[1], th * 1.6, th * FW[1]);
  const all = [palm, part[1], part[2], part[3], part[4], part[5]], line = Math.max(1.6, gap * .05), r = th / 2, each = all.map(q => `<path d="${q}"/>`).join('');
  let s = `<g><g fill="${col}" stroke="${col}" stroke-width="${2 * line}" stroke-linejoin="round">${each}</g><g fill="${faint ? '#efe3da' : '#fff3ea'}">${each}</g>`;
  [1, 2, 3, 4, 5].forEach(f => { if (on.has(f)) s += `<path d="${part[f]}" fill="${col}"/>`; });
  if (on.size) s += `<path d="${palm}" fill="#fff3ea"/>`;                 /* the colour stops where the finger meets the hand */
  [1, 2, 3, 4, 5].forEach(f => { s += `<text x="${tip[f][0].toFixed(1)}" y="${(tip[f][1] + r * .12).toFixed(1)}" dy=".36em" text-anchor="middle" font-size="${(th * (f === 5 ? .74 : .84)).toFixed(1)}" font-weight="800" fill="${on.has(f) ? '#fff' : col}">${f}</text>`; });
  return s + `<text x="${(mean - d * ks * .1).toFixed(1)}" y="${(y0 + e * .82).toFixed(1)}" dy=".36em" text-anchor="middle" font-size="${(th * .8).toFixed(1)}" font-weight="700" fill="${col}" opacity=".75">${d > 0 ? 'R' : 'L'}</text></g>`;
}
/* the same hand on its own, like the finger chart at the front of a piano book */
function handChart(hand, on, w = 130) {
  const d = hand === 'R' ? 1 : -1, g = w / 5.9, h = w * 1.16, X = v => w / 2 + d * v * g;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${hand === 'R' ? 'Right' : 'Left'} hand${on.size ? ', finger ' + [...on].join(' and ') : ''}">${handArt({ d, gap: g, y0: h * .36, e: h * .52, on, col: `var(--${hand})`, tip: [0, [X(-2.35), h * .54], [X(-1.2), h * .2], [X(-.02), h * .11], [X(1.12), h * .18], [X(2.2), h * .36]] })}</svg>`;
}
if (typeof module !== 'undefined') module.exports = { handArt, handChart };
