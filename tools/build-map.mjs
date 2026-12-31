// 地図データ(japan.geojson)を、ゲーム用の js/map-data.js に変換する開発用ツール。
// 使い方: node tools/build-map.mjs <japan.geojson のパス>
// 元データ: https://github.com/dataofjapan/land （地球地図日本 / 国土地理院）
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) { console.error('japan.geojson のパスを指定してください'); process.exit(1); }
const geo = JSON.parse(readFileSync(src, 'utf8'));

const KX = 111.32 * Math.cos(36 * Math.PI / 180); // だいたい 1 = 1km
const TOL = 0.6;       // 輪郭を簡略化する細かさ(km)
const MIN_AREA = 5;    // これより小さい島は省く(km2)
const OKINAWA = 47, TOKYO = 13, HOKKAIDO = 1;
const NEAR = { [TOKYO]: 0, [OKINAWA]: 15, [HOKKAIDO]: Infinity, 42: 60, 46: 10, 32: 20 }; // 敵の形に含める島の距離(km)
const NEAR_DEFAULT = 75;

const project = ([lon, lat]) => [lon * KX, -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI * KX];
const key = p => p[0].toFixed(6) + ',' + p[1].toFixed(6);
const edgeKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const area = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s / 2); };

// どの辺をどの県が使っているかを記録し、県境が両側で同じ形になるようにする
const rings = [], owners = new Map();
for (const f of geo.features) {
  const id = f.properties.id;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) {
    const pts = poly[0].slice(0, -1), keys = pts.map(key);
    rings.push({ id, pts: pts.map(project), keys, lat: Math.max(...pts.map(p => p[1])) });
    keys.forEach((k, i) => {
      const e = edgeKey(k, keys[(i + 1) % keys.length]);
      if (!owners.has(e)) owners.set(e, new Set());
      owners.get(e).add(id);
    });
  }
}

function simplify(pts) { // Douglas-Peucker
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, L = dx * dx + dy * dy;
    let far = -1, max = TOL * TOL;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax, py = pts[i][1] - ay;
      const t = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > max) { max = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function simplifyRing({ pts, keys }) {
  const n = pts.length;
  const own = keys.map((k, i) => [...owners.get(edgeKey(k, keys[(i + 1) % n]))].sort().join());
  let cuts = keys.map((_, i) => i).filter(i => own[i] !== own[(i + n - 1) % n]);
  if (cuts.length < 2) { // 島など: 決まった2点で分ける
    let a = 0; for (let i = 1; i < n; i++) if (keys[i] < keys[a]) a = i;
    let b = a, m = -1;
    for (let i = 0; i < n; i++) { const d = Math.hypot(pts[i][0] - pts[a][0], pts[i][1] - pts[a][1]); if (d > m) { m = d; b = i; } }
    cuts = [a, b].sort((x, y) => x - y);
  }
  const out = [];
  cuts.forEach((s, c) => {
    const e = cuts[(c + 1) % cuts.length], arc = [];
    for (let i = s; ; i = (i + 1) % n) { arc.push(i); if (i === e && arc.length > 1) break; }
    const flip = keys[s] > keys[e]; if (flip) arc.reverse();
    const r = simplify(arc.map(i => pts[i])); if (flip) r.reverse();
    out.push(...r.slice(0, -1));
  });
  return out;
}

const byId = {};
for (const r of rings) {
  if (r.id !== OKINAWA && r.lat < 30) continue;                 // 奄美・小笠原など
  if (r.id === TOKYO && r.lat < 33) continue;
  if (area(r.pts) < MIN_AREA) continue;
  const p = simplifyRing(r); if (p.length < 4) continue;
  (byId[r.id] ??= []).push(p);
}

const prefs = {};
for (const [id, polys] of Object.entries(byId)) {
  polys.sort((a, b) => area(b) - area(a));
  const main = polys[0], lim = NEAR[id] ?? NEAR_DEFAULT;
  const near = p => p === main || p.some(a => main.some(b => Math.hypot(a[0] - b[0], a[1] - b[1]) <= lim));
  const body = polys.filter(near), rest = polys.filter(p => !body.includes(p));
  prefs[id] = { body, rest: +id === OKINAWA ? [] : rest };
}

// 沖縄は左上の別枠に置く
const box = ps => { const x = ps.flat().map(p => p[0]), y = ps.flat().map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const all = Object.entries(prefs).filter(([id]) => +id !== OKINAWA).flatMap(([, v]) => [...v.body, ...v.rest]);
const [x0, y0, x1, y1] = box(all), PAD = 30;
const [ox, oy, ox1, oy1] = box(prefs[OKINAWA].body), S = 2.2, IX = 90, IY = 330;
prefs[OKINAWA].body = prefs[OKINAWA].body.map(r => r.map(([x, y]) => [(x - ox) * S + IX + x0 - PAD, (y - oy) * S + IY + y0 - PAD]));
const inset = [IX - 40, IY - 40, (ox1 - ox) * S + 80, (oy1 - oy) * S + 80].map(Math.round);

const flat = r => r.flatMap(([x, y]) => [+(x - x0 + PAD).toFixed(1), +(y - y0 + PAD).toFixed(1)]);
const out = {};
let count = 0;
for (const [id, v] of Object.entries(prefs)) {
  out[id] = { n: v.body.length, p: [...v.body, ...v.rest].map(flat) }; // 先頭 n 個が敵の形
  count += out[id].p.reduce((s, r) => s + r.length / 2, 0);
}
const lines = Object.entries(out).map(([id, v]) => `${id}:${JSON.stringify(v)}`).join(',\n');
writeFileSync(new URL('../js/map-data.js', import.meta.url),
  `// tools/build-map.mjs が作ったファイル。手で直さないこと。\n// 「地球地図日本」（国土地理院）https://www.gsi.go.jp/kankyochiri/gm_jpn.html をもとに加工\nwindow.MAP={w:${Math.ceil(x1 - x0 + PAD * 2)},h:${Math.ceil(y1 - y0 + PAD * 2)},inset:${JSON.stringify(inset)},prefs:{\n${lines}\n}};\n`);
console.log('県:', Object.keys(out).length, '点:', count);
