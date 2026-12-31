// 画面の切り替え、日本地図、図かん、バトル中の表示。
{
  const $ = id => document.getElementById(id);
  const regionOf = code => REGIONS.find(r => r.prefs.includes(code));
  const label = r => r.name + (r.boss ? '' : '地方');
  const toPath = polys => polys.map(r => { let d = ''; for (let i = 0; i < r.length; i += 2) d += (i ? 'L' : 'M') + r[i] + ' ' + r[i + 1]; return d + 'Z'; }).join('');
  const D = {}; for (const c in PREFS) D[c] = toPath(MAP.prefs[c].p);
  const bounds = polys => {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const r of polys) for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); }
    return [a, b, c - a, d - b];
  };
  const [ix, iy, iw, ih] = MAP.inset;
  const INSET = `<rect class="inset" x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="24"/>`;
  const svg = (inner, cls = '') => `<svg class="${cls}" viewBox="0 0 ${MAP.w} ${MAP.h}" role="img" aria-label="日本の地図">${INSET}${inner}</svg>`;

  // 県の形だけの絵
  function shapeSVG(code) {
    const polys = MAP.prefs[code].p.slice(0, MAP.prefs[code].n), [x, y, w, h] = bounds(polys), m = Math.max(w, h) * 0.05;
    return `<svg viewBox="${x - m} ${y - m} ${w + m * 2} ${h + m * 2}" aria-hidden="true"><path vector-effect="non-scaling-stroke" style="stroke-width:2;stroke:${regionOf(code).side}" fill="${regionOf(code).color}" d="${toPath(polys)}"/></svg>`;
  }
  // 日本のどこにあるか。地方を押すと、その地方が大きくなる（data-zoom）
  function whereSVG(code) {
    const [x, y, w, h] = bounds(MAP.prefs[code].p.slice(0, MAP.prefs[code].n)), own = REGIONS.indexOf(regionOf(code));
    const land = REGIONS.map((r, i) => `<g data-zoom="${i}">${r.prefs.map(c => `<path class="${c === code ? 'me' : ''}" d="${D[c]}"/>`).join('')}</g>`).join('');
    return `<svg class="where" data-zoom="${own}" viewBox="0 0 ${MAP.w} ${MAP.h}" role="img" aria-label="日本の地図">${INSET}${land}<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.max(w, h) / 2 + 55}"/></svg>`;
  }
  // 1つの地方だけを大きく見せる地図。code の県を赤くする
  function regionSVG(i, code) {
    const region = REGIONS[i], OKI = 47;
    let [x, y, w, h] = bounds(region.prefs.filter(c => c !== OKI).flatMap(c => MAP.prefs[c].p.slice(0, MAP.prefs[c].n))), extra = '';
    const path = (c, more = '') => `<path class="${c === code ? 'me' : region.prefs.includes(c) ? 'in' : ''}" d="${D[c]}" ${more}/>`;
    if (region.prefs.includes(OKI)) { // 沖縄は九州の右下の別枠に置く
      const left = x + w + 25, top = y + h - ih;
      extra = `<rect class="inset" x="${left}" y="${top}" width="${iw}" height="${ih}" rx="16"/>${path(OKI, `transform="translate(${left - ix} ${top - iy})"`)}`;
      w += 25 + iw;
    }
    const m = Math.max(w, h) * 0.05, codes = Object.keys(D).map(Number).filter(c => c !== OKI && c !== code);
    const mine = codes.filter(c => region.prefs.includes(c)), others = codes.filter(c => !region.prefs.includes(c));
    return `<svg class="near" viewBox="${x - m} ${y - m} ${w + m * 2} ${h + m * 2}" role="img" aria-label="${label(region)}の 地図">${[...others, ...mine].map(c => path(c)).join('')}${code !== OKI && region.prefs.includes(code) ? path(code) : ''}${extra}</svg>`;
  }
  const goodsHTML = c => `<div class="goods">${SPECIALTIES[c].map(p => `<div><img src="${p.src}" alt=""><p><small>${PREFS[c].kana}の ${PREFS[c].label}</small><b>${p.name}</b>${p.note}</p></div>`).join('')}</div>`;

  // ---- 画面の切り替え ----
  let screen = 'title', bookFrom = 'title';
  function go(name) {
    if (name === 'book') { if (screen !== 'book') bookFrom = screen; drawBook(); }
    if (name === 'stages') drawStages();
    if (name !== 'battle') { Game.stop(); Sound.music(null); $('banner').innerHTML = ''; $('panel').hidden = true; }
    for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== name;
    screen = name;
  }

  // ---- ステージをえらぶ ----
  // 地方の外がわの線。地方の中で1つの県だけが使う辺をつないで作る。
  function outline(region) {
    const rings = region.prefs.flatMap(c => MAP.prefs[c].p), seen = {};
    const edges = r => { const out = []; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, p = r[i] + ' ' + r[i + 1], q = r[j] + ' ' + r[j + 1]; out.push([p, q, p < q ? p + '|' + q : q + '|' + p]); } return out; };
    const all = rings.map(edges);
    for (const es of all) for (const e of es) seen[e[2]] = (seen[e[2]] || 0) + 1;
    let d = '';
    for (const es of all) { let pen = false; for (const [p, q, k] of es) { if (seen[k] > 1) pen = false; else { d += (pen ? '' : 'M' + p) + 'L' + q; pen = true; } } }
    return d;
  }
  const EDGE = REGIONS.map(outline);
  // 地方の名前を置く場所（地図の中の割合）
  const SPOT = { kyushu: [0.14, 0.87], shikoku: [0.25, 0.86], chugoku: [0.19, 0.66], kinki: [0.4, 0.84], chubu: [0.45, 0.62], kanto: [0.67, 0.7], tohoku: [0.59, 0.43], hokkaido: [0.68, 0.17] };
  let picked = 0;
  function drawStages() {
    $('stageMap').innerHTML = svg(REGIONS.map((r, i) => `<g class="region" data-pick="${i}" style="--c:${r.color}">${r.prefs.map(c => `<path d="${D[c]}"/>`).join('')}<path class="edge" d="${EDGE[i]}"/></g>`).join('')
      + '<g id="top"></g>' + REGIONS.map((r, i) => `<text data-label="${i}" x="${SPOT[r.id][0] * MAP.w}" y="${SPOT[r.id][1] * MAP.h}">${r.id === 'kyushu' ? '九州' : r.name}</text>`).join(''));
    $('stageList').innerHTML = REGIONS.map((r, i) => {
      const n = r.prefs.filter(Save.isBeaten).length, done = Save.isCleared(r.id);
      return `<button id="stage-${r.id}" data-pick="${i}" class="${done ? 'done' : ''} ${r.boss ? 'boss' : ''}" style="--c:${r.color}"><i></i><span>${label(r)}<em>${r.yomi}</em></span><b>${r.boss ? 'ラスボス ' : ''}${done ? 'クリア！ ' : ''}${n}／${r.prefs.length}</b></button>`;
    }).join('');
    const next = REGIONS.findIndex(r => !Save.isCleared(r.id));
    pick(next < 0 ? picked : next);
  }
  function pick(i) {
    picked = i;
    for (const el of document.querySelectorAll('#stages [data-pick]')) { const on = +el.dataset.pick === i; el.classList.toggle('on', on); if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', on); }
    for (const el of document.querySelectorAll('#stageMap [data-label]')) el.classList.toggle('on', +el.dataset.label === i);
    $('top').before(document.querySelector('#stageMap .region.on')); // えらんだ地方の線を一番上に出す
    $('startStage').textContent = `${label(REGIONS[i])}で あそぶ`;
  }

  // ---- 図かん ----
  function drawBook() {
    $('bookCount').textContent = `${Save.count()}／47`;
    $('bookList').innerHTML = REGIONS.map(r => `<h3>${label(r)}</h3><div class="cards">${r.prefs.map(c => Save.isBeaten(c)
      ? `<button data-pref="${c}">${shapeSVG(c)}${PREFS[c].kana}</button>`
      : `<button class="no" disabled>${shapeSVG(c)}？？？</button>`).join('')}</div>`).join('');
  }
  // zoom が地方の番号なら、その地方を大きく見せる。なければ県の形と日本地図
  function showMaps(c, zoom = -1) {
    const own = REGIONS.indexOf(regionOf(c)), big = zoom >= 0;
    $('maps').dataset.code = c; $('maps').classList.toggle('zoom', big);
    $('maps').innerHTML = big
      ? `<div class="mapbox" data-back>${regionSVG(zoom, c)}</div><button id="zoomBack" data-back>日本地図に もどす</button>`
      : `${shapeSVG(c)}<div class="mapbox">${whereSVG(c)}</div><button id="zoomIn" data-zoom="${own}">${label(REGIONS[own])}を 大きく 見る</button>`;
  }
  function openDetail(c) {
    $('detail').innerHTML = `<h2>${PREFS[c].kana}</h2><div class="pair" id="maps"></div>${goodsHTML(c)}<div class="row mid"><button data-say="${c}">名前を 聞く</button><button data-close>とじる</button></div>`;
    showMaps(c); $('detail').showModal(); $('detail').scrollTop = 0; Sound.speak(PREFS[c].kanji);
  }

  // ---- バトル ----
  const banner = html => { $('banner').innerHTML = html; };
  function panel(html, gold = false) { $('panel').className = gold ? 'gold' : ''; $('panel').innerHTML = html; $('panel').hidden = !html; $('panel').querySelector('.big')?.focus({ preventScroll: true }); }
  function startStage(i) { go('battle'); panel(''); $('pause').hidden = false; Sound.music(REGIONS[i].boss ? 'boss' : 'battle'); $('battle').style.background = THEMES[REGIONS[i].theme].frame; Game.start(i); showPower(Game.state.power / SPECIAL.need); }
  function pause(v) {
    const s = Game.state;
    if (!s || s.paused === v || s.phase === 'lose' || s.phase === 'clear') return;
    Game.pause(v); Sound.pauseMusic(v);
    panel(v ? '<h2>一時てい止</h2><button class="big" data-act="resume">つづける</button><button data-act="stages">ステージを えらぶ</button><button class="sound"></button>' : '');
    showSound();
  }
  function showPower(v) { const b = $('special'); b.style.setProperty('--v', v * 100 + '%'); b.disabled = v < 1; }
  $('special').addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); Game.special(); });
  Game.init($('game'), {
    appear(e) {
      banner(e.boss ? `<div class="in boss">ラスボス！<br>${e.pref.kana} が<br>あらわれた！</div>` : `<div class="in">${e.pref.kana} が<br>あらわれた！<div class="atk"><img src="${e.goods[0].src}" alt=""><p><small>${e.pref.kana}の ${e.pref.label}</small>${e.goods[0].name}で<br>こうげき！</p></div></div>`);
      if (e.boss) Sound.play('warn');
      Sound.speak(`${e.boss ? 'ラスボス、' : ''}${e.pref.kanji}が、あらわれた！`);
    },
    fight() { banner(''); },
    power: showPower,
    special() { banner('<div class="cut">ひっさつ<br>にじ色ビーム！</div>'); setTimeout(() => { if ($('banner').querySelector('.cut')) banner(''); }, 1100); Sound.speak('ひっさつ、にじ色ビーム！'); },
    beat(e, end) {
      Save.beat(e.code);
      banner(`<div class="card"><h2>${e.pref.kana}</h2><p>を たおした！</p>${regionSVG(REGIONS.indexOf(regionOf(e.code)), e.code)}${e.goods.length > 1 ? `<div class="trio">${e.goods.map(p => `<div><img src="${p.src}" alt="">${p.name}</div>`).join('')}</div>` : goodsHTML(e.code)}</div>`);
      Sound.speak(`${e.pref.kanji}を、たおした！`);
      if (end) { const s = Game.state, r = REGIONS[s.stage]; Save.clear(r.id); $('pause').hidden = true; Sound.music(null); setTimeout(() => { if (Game.state === s) stageClear(s.stage); }, 4500); }
    },
    lose(e) {
      $('pause').hidden = true; Sound.music(null); Sound.play('lose'); banner('');
      setTimeout(() => { if (Game.state?.phase === 'lose') panel(`<h2>ざんねん！</h2><p>${e.pref.kana} に まけちゃった。<br>体力 まんたんで もういちど！</p><button class="big" data-act="retry">もういちど</button><button data-act="stages">ステージを えらぶ</button>`); }, 700);
    },
  });
  const namesHTML = r => `<div class="names">${r.prefs.map(c => `<button data-pref="${c}">${PREFS[c].kana}</button>`).join('')}</div>`; // おすと場所を表示
  function stageClear(i) {
    const r = REGIONS[i]; banner(''); Sound.play('clear');
    const all = Save.count() === 47;
    if (r.boss) return panel(`<h2>${all ? '日本を ぜんぶ<br>おぼえた！' : 'ラスボスに<br>かった！'}</h2>${shapeSVG(1)}${namesHTML(r)}<p>${all ? '47都道ふ県 ぜんぶ たおしたよ。<br>おめでとう！' : `ほっかいどうを たおしたよ。おめでとう！<br>のこりは あと ${47 - Save.count()}。ぜんぶ 図かんに あつめよう！`}</p><button class="big" data-act="stages">ステージを えらぶ</button><button data-act="book">図かん</button>`, true);
    panel(`<h2>${label(r)}<br>クリア！</h2><p>たおした 県を おすと、場所が わかるよ</p>${namesHTML(r)}<button class="big" data-act="next">つぎの ステージ</button><button data-act="stages">ステージを えらぶ</button>`);
  }

  // ---- 操作 ----
  const showSound = () => document.querySelectorAll('.sound').forEach(b => { b.textContent = Save.sound ? '音 オン' : '音 オフ'; b.setAttribute('aria-pressed', Save.sound); });
  addEventListener('pointerdown', Sound.unlock, true);
  addEventListener('keydown', Sound.unlock, true);
  document.addEventListener('click', ev => {
    const t = ev.target.closest('button,[data-pick],[data-zoom],[data-back]'); if (!t) return;
    Sound.unlock();
    if (t.id === 'special') return;
    if (t.classList.contains('sound')) { Sound.toggle(); showSound(); return; }
    Sound.play('button');
    if (t.dataset.go) go(t.dataset.go);
    else if (t.id === 'toStages') go('stages');
    else if (t.id === 'bookBack') go(bookFrom);
    else if (t.id === 'pause') pause(true);
    else if (t.id === 'startStage') startStage(picked);
    else if (t.dataset.pick) pick(+t.dataset.pick);
    else if (t.dataset.pref) openDetail(+t.dataset.pref);
    else if (t.dataset.zoom) showMaps(+$('maps').dataset.code, +t.dataset.zoom);
    else if ('back' in t.dataset) showMaps(+$('maps').dataset.code);
    else if (t.dataset.say) Sound.speak(PREFS[t.dataset.say].kanji);
    else if ('close' in t.dataset) $('detail').close();
    else if (t.dataset.act === 'resume') pause(false);
    else if (t.dataset.act === 'retry') { const boss = REGIONS[Game.state.stage].boss; panel(''); $('pause').hidden = false; Sound.music(boss ? 'boss' : 'battle'); Game.retry(); }
    else if (t.dataset.act === 'next') startStage(Game.state.stage + 1);
    else if (t.dataset.act) go(t.dataset.act === 'book' ? (bookFrom = 'stages', screen = 'stages', 'book') : 'stages');
  });
  addEventListener('keydown', ev => { if (screen === 'battle' && (ev.code === 'Escape' || ev.code === 'KeyP') && !ev.repeat) pause(!Game.state.paused); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  addEventListener('blur', () => pause(true));

  $('titleMap').innerHTML = svg(REGIONS.map(r => r.prefs.map(c => `<path fill="${r.color}" d="${D[c]}"/>`).join('')).join(''));
  showSound();
}
