// データと画面の文字を確認する。使い方: node tools/check.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const w = {}; w.window = w; vm.createContext(w);
for (const f of ['js/prefectures.js', 'js/map-data.js', 'js/specialties.js']) vm.runInContext(read(f), w);
const { PREFS, REGIONS, MAP, enemyStats, SPECIALTIES } = w;

const order = REGIONS.flatMap(r => [...r.prefs]);
assert.equal(order.length, 47); assert.equal(new Set(order).size, 47);
assert.equal(new Set(order.map(c => PREFS[c].kana)).size, 47);
assert.equal(REGIONS.map(r => r.prefs.length).join('/'), '8/4/5/7/9/7/6/1');
for (const c of order) assert.ok(MAP.prefs[c].n >= 1 && MAP.prefs[c].p[0].length > 40, '輪郭: ' + PREFS[c].kanji);

for (const c of order) assert.ok(SPECIALTIES[c].length === (c === 1 ? 3 : 1) && SPECIALTIES[c].every(p => p.name && p.note), '名産品: ' + PREFS[c].kanji);
assert.equal(new Set(order.flatMap(c => SPECIALTIES[c].map(p => p.name))).size, 49);

const pts = c => new Set(MAP.prefs[c].p.flatMap(r => r.flatMap((v, i) => i % 2 ? [] : [v + ',' + r[i + 1]])));
const touch = (a, b) => { const q = pts(b); return [...pts(a)].filter(p => q.has(p)).length >= 2; };
const sea = [];
for (const r of REGIONS) r.prefs.forEach((c, i) => { if (i && !touch(r.prefs[i - 1], c)) sea.push(PREFS[r.prefs[i - 1]].kanji + '→' + PREFS[c].kanji); });
assert.deepEqual(sea, ['沖縄県→鹿児島県']);
console.log('ステージ内で陸つづきでないところ:', sea.join());
REGIONS.slice(1).forEach((r, i) => { const a = REGIONS[i].prefs.at(-1), b = r.prefs[0]; console.log('  次の地方へ:', PREFS[a].kanji, '→', PREFS[b].kanji, touch(a, b) ? '陸つづき' : '海をはさむ'); });

const boss = enemyStats(7, 0);
REGIONS.slice(0, 7).forEach((r, s) => r.prefs.forEach((c, i) => {
  const e = enemyStats(s, i);
  assert.ok(boss.hp >= e.hp * 2.9 && boss.damage > e.damage && Math.min(...boss.speed) > e.speed && Math.max(...boss.every) < e.every, '北海道のほうが強い: ' + PREFS[c].kanji);
}));

// 小学1〜3年生の配当漢字（80 + 160 + 200）
const G = ['一右雨円王音下火花貝学気九休玉金空月犬見五口校左三山子四糸字耳七車手十出女小上森人水正生青夕石赤千川先早草足村大男竹中虫町天田土二日入年白八百文木本名目立力林六',
  '引羽雲園遠何科夏家歌画回会海絵外角楽活間丸岩顔汽記帰弓牛魚京強教近兄形計元言原戸古午後語工公広交光考行高黄合谷国黒今才細作算止市矢姉思紙寺自時室社弱首秋週春書少場色食心新親図数西声星晴切雪船線前組走多太体台地池知茶昼長鳥朝直通弟店点電刀冬当東答頭同道読内南肉馬売買麦半番父風分聞米歩母方北毎妹万明鳴毛門夜野友用曜来里理話',
  '悪安暗医委意育員院飲運泳駅央横屋温化荷界開階寒感漢館岸起期客究急級宮球去橋業曲局銀区苦具君係軽血決研県庫湖向幸港号根祭皿仕死使始指歯詩次事持式実写者主守取酒受州拾終習集住重宿所暑助昭消商章勝乗植申身神真深進世整昔全相送想息速族他打対待代第題炭短談着注柱丁帳調追定庭笛鉄転都度投豆島湯登等動童農波配倍箱畑発反坂板皮悲美鼻筆氷表秒病品負部服福物平返勉放味命面問役薬由油有遊予羊洋葉陽様落流旅両緑礼列練路和'];
assert.deepEqual(G.map(g => new Set(g).size), [80, 160, 200]);
const ok = new Set(G.join(''));
const html = read('index.html').replace(/<head>[\s\S]*?<\/head>/, m => m.match(/<title>.*<\/title>/)[0]).replace(/<script[\s\S]*?<\/script>/g, '');
const js = ['js/ui.js', 'js/game.js'].map(f => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')).join('');
const bad = new Set([...(html + js + REGIONS.map(r => r.name + r.yomi).join('') + order.map(c => PREFS[c].kana + PREFS[c].label + SPECIALTIES[c].map(p => p.name + p.note).join('')).join(''))].filter(c => /\p{Script=Han}/u.test(c) && !ok.has(c)));
assert.deepEqual([...bad], [], '3年生までに習わない漢字');
console.log('すべてOK');
