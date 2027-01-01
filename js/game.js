// バトル部分。画面(480x800)の中の動き・弾・当たり判定・描画を受け持つ。
window.Game = (() => {
  const W = 480, H = 800, HP = 100, FONT = '"Hiragino Maru Gothic ProN","BIZ UDPGothic","Yu Gothic UI",Meiryo,sans-serif';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set();
  let cv, g, on = {}, s = null, raf = 0, last = 0, scale = 1;

  const images = {};
  function iconsOf(code) { // 名産品の絵（弾に使う）
    return images[code] ??= SPECIALTIES[code].map(p => { const i = new Image(); i.src = p.src; return i; });
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---- 敵の形 ----
  function makeShape(code, maxW, maxH) {
    const { n, p } = MAP.prefs[code], polys = p.slice(0, n);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const r of polys) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
    const k = Math.min(maxW / (x1 - x0), maxH / (y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const pts = polys.map(r => r.map((v, i) => (v - (i % 2 ? cy : cx)) * k));
    const path = new Path2D();
    for (const r of pts) { for (let i = 0; i < r.length; i += 2) i ? path.lineTo(r[i], r[i + 1]) : path.moveTo(r[0], r[1]); path.closePath(); }
    return { pts, path, w: (x1 - x0) * k, h: (y1 - y0) * k };
  }
  function inside(shape, x, y) {
    if (Math.abs(x) > shape.w / 2 || Math.abs(y) > shape.h / 2) return false;
    let c = false;
    for (const r of shape.pts) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if ((r[i + 1] > y) !== (r[j + 1] > y) && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
    return c;
  }
  // 厚みのある島の絵を先に作っておく
  function makeSprite(shape, region) {
    const pad = 24, q = 2, make = draw => {
      const c = document.createElement('canvas'); c.width = (shape.w + pad * 2) * q; c.height = (shape.h + pad * 2) * q;
      const x = c.getContext('2d'); x.scale(q, q); x.translate(shape.w / 2 + pad, shape.h / 2 + pad); x.lineJoin = 'round'; draw(x); return c;
    };
    const normal = make(x => {
      x.fillStyle = region.side; x.strokeStyle = region.side; x.lineWidth = 2;
      for (let d = 13; d > 0; d--) { x.save(); x.translate(0, d); x.fill(shape.path); x.stroke(shape.path); x.restore(); }
      const l = x.createLinearGradient(0, -shape.h / 2, 0, shape.h / 2); l.addColorStop(0, '#fff'); l.addColorStop(0.35, region.color); l.addColorStop(1, region.color);
      x.fillStyle = l; x.fill(shape.path); x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.stroke(shape.path);
    });
    const flash = make(x => { x.fillStyle = '#fff'; x.fill(shape.path); });
    return { normal, flash, pad };
  }

  // ---- 進行 ----
  function spawn() {
    const region = REGIONS[s.stage], code = region.prefs[s.index], st = enemyStats(s.stage, s.index);
    const shape = makeShape(code, st.boss ? 330 : 215, st.boss ? 235 : 185);
    s.enemy = { ...st, code, pref: PREFS[code], goods: SPECIALTIES[code], icons: iconsOf(code), max: st.hp, shape, sprite: makeSprite(shape, region), x: W / 2, y: -200, homeY: st.boss ? 265 : 250, t: 0, cool: 1.1, kind: 0, flash: 0, charge: 0 };
    s.shots = []; s.bullets = [];
    s.phase = 'intro'; s.time = st.boss ? 3.4 : 2;
    on.appear?.(s.enemy);
  }
  function start(stage, index = 0) {
    s = { stage, index, hp: HP, shown: HP, x: W / 2, y: 650, tx: W / 2, ty: 650, safe: 0, gun: 0, power: s?.power || 0, beam: 0, beamHit: 0, shots: [], bullets: [], bits: [], shake: 0, t: 0, paused: false, phase: 'intro', time: 0, enemy: null };
    s.theme = THEMES[REGIONS[stage].theme];
    s.props = s.theme.items.flatMap(([n, v, a, b, art]) => Array.from({ length: n }, (_, i) => ({ x: rand(0, W), y: (i + Math.random()) / n * (H + 200) - 100, r: rand(a, b), v, k: i, art })));
    keys.clear(); spawn(); resize();
    cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop);
  }
  const retry = () => start(s.stage, s.index);
  function stop() { cancelAnimationFrame(raf); s = null; }
  function pause(v) { if (s) { s.paused = v; keys.clear(); last = performance.now(); } }

  function shoot(angle, speed, r = 15) {
    const e = s.enemy;
    s.bullets.push({ x: e.x, y: e.y + e.shape.h * 0.25, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, icon: e.icons[e.kind % e.icons.length] });
  }
  function attack(kind, speed) {
    const e = s.enemy, aim = Math.atan2(s.y - (e.y + e.shape.h * 0.25), s.x - e.x);
    if (kind === 0) shoot(aim, speed, 18);                                   // ねらいうち
    if (kind === 1) for (const d of [-0.36, 0, 0.36]) shoot(aim + d, speed); // 3方向
    if (kind === 2) { const o = rand(-0.12, 0.12); for (let i = 0; i < 6; i++) shoot(Math.PI * (0.16 + i * 0.136) + o, speed * 0.8); } // ばらまき
    Sound.play('fire');
  }
  function enemyAttack(e) {
    if (!e.boss) { attack(s.stage === 0 && s.index < 2 ? 0 : e.kind++ % 3, e.speed); e.cool = e.every; return; }
    const lv = bossLevel(e), sp = e.speed[lv], k = e.kind++ % 3;
    attack(k, sp);
    if (lv === 1 && k === 0) { shoot(Math.PI * 0.36, sp); shoot(Math.PI * 0.64, sp); }
    if (lv === 2 && k !== 1) attack(k === 0 ? 1 : 0, sp * 0.72);
    e.cool = e.every[lv];
  }
  const bossLevel = e => e.hp > e.max * 2 / 3 ? 0 : e.hp > e.max / 3 ? 1 : 2;

  function burst(x, y, n, color, power) {
    for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(0.2, 1) * power; s.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(2, 7), life: rand(0.3, 0.9), color }); }
  }

  // ひっさつわざ「にじ色ビーム」: 敵の弾を消しながら、大きなダメージを与える
  function special() {
    if (!s || s.paused || s.phase !== 'fight' || s.beam > 0 || s.power < SPECIAL.need) return;
    s.power = 0; s.beam = SPECIAL.time; s.beamHit = 0; on.power?.(0); on.special?.(); Sound.play('beam');
  }
  function charge() {
    if (s.power >= SPECIAL.need) return;
    s.power++; on.power?.(s.power / SPECIAL.need);
    if (s.power === SPECIAL.need) Sound.play('ready');
  }
  function beam(dt) {
    const e = s.enemy;
    s.beam = Math.max(0, s.beam - dt); s.safe = Math.max(s.safe, 0.4); s.shake = Math.max(s.shake, 0.35);
    for (const b of s.bullets) burst(b.x, b.y, 5, '#ffe14d', 150);
    s.bullets = []; e.cool = Math.max(e.cool, 0.9);
    const goal = Math.floor(SPECIAL.hits * (1 - s.beam / SPECIAL.time));
    if (goal > s.beamHit) { e.hp = Math.max(0, e.hp - (goal - s.beamHit)); s.beamHit = goal; e.flash = 1; burst(e.x + rand(-60, 60), e.y + rand(-50, 50), 6, ['#ff6a5a', '#ffe14d', '#6fe08a', '#6cc8ff'][goal % 4], 260); }
    if (e.hp <= 0) win();
  }

  function update(dt) {
    s.t += dt;
    const e = s.enemy, boss = REGIONS[s.stage].boss;
    for (const p of s.props) { p.y += p.v * dt; if (p.y > H + 100) { p.y -= H + 200; p.x = rand(0, W); } }
    for (const b of s.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; }
    s.bits = s.bits.filter(b => b.life > 0);
    s.shake = Math.max(0, s.shake - dt * 2.5); s.safe = Math.max(0, s.safe - dt);
    s.shown += (s.hp - s.shown) * Math.min(1, dt * 8);

    // 自分の動き
    if (s.phase !== 'lose') {
      const kx = (keys.has('ArrowRight') || keys.has('KeyD')) - (keys.has('ArrowLeft') || keys.has('KeyA'));
      const ky = (keys.has('ArrowDown') || keys.has('KeyS')) - (keys.has('ArrowUp') || keys.has('KeyW'));
      if (kx || ky) { const m = 330 * dt / Math.hypot(kx, ky); s.tx = s.x + kx * m; s.ty = s.y + ky * m; }
      s.tx = clamp(s.tx, 26, W - 26); s.ty = clamp(s.ty, 480, 676);
      const f = kx || ky ? 1 : Math.min(1, dt * 20); s.x += (s.tx - s.x) * f; s.y += (s.ty - s.y) * f;
    }

    // 敵の動き
    e.t += dt; e.flash = Math.max(0, e.flash - dt * 8);
    if (s.phase === 'intro') {
      e.y += (e.homeY - e.y) * Math.min(1, dt * 4);
      if ((s.time -= dt) <= 0) { s.phase = 'fight'; e.t = 0; on.fight?.(); }
    } else if (s.phase === 'fight') {
      const room = Math.max(0, W / 2 - Math.max(e.shape.w / 2, e.pref.kana.length * 19) - 12);
      e.x = W / 2 + Math.sin(e.t * (boss ? 0.7 : 0.75 + s.stage * 0.03)) * room; e.y = e.homeY + Math.sin(e.t * 1.7) * 8;
      if ((s.gun -= dt) <= 0) { s.gun = 0.16; s.shots.push({ x: s.x, y: s.y - 30 }); }
      e.cool -= dt; e.charge = e.cool < 0.35 ? 1 - Math.max(0, e.cool) / 0.35 : 0; // 光ったら撃つ合図
      if (e.cool <= 0) enemyAttack(e);
      if (s.beam > 0) beam(dt);
    } else if (s.phase === 'won' && (s.time -= dt) <= 0) {
      s.index++; s.hp = Math.min(HP, s.hp + 30); spawn(); return;
    }

    // 弾
    for (const b of s.shots) {
      b.y -= 640 * dt;
      if (s.phase === 'fight' && inside(e.shape, b.x - e.x, b.y - e.y)) {
        b.dead = true; e.hp--; charge(); e.flash = 1; burst(b.x, b.y, 3, '#fff6b0', 130); Sound.play('hit');
        if (e.hp <= 0) { win(); break; }
      }
    }
    s.shots = s.shots.filter(b => !b.dead && b.y > -20);
    for (const b of s.bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (s.phase === 'fight' && !s.safe && Math.hypot(b.x - s.x, b.y - s.y) < b.r * 0.7 + 11) {
        b.dead = true; s.hp = Math.max(0, s.hp - e.damage); s.safe = 1.3; s.shake = 1; burst(s.x, s.y, 14, '#ffb14a', 200); Sound.play('hurt');
        if (s.hp <= 0) { s.phase = 'lose'; s.beam = 0; s.bullets = []; s.shots = []; burst(s.x, s.y, 40, '#fff', 260); on.lose?.(e); break; }
      }
    }
    s.bullets = s.bullets.filter(b => !b.dead && b.y < H + 30 && b.y > -30 && b.x > -30 && b.x < W + 30);
  }
  function win() {
    const e = s.enemy, r = REGIONS[s.stage], end = s.index === r.prefs.length - 1;
    s.bullets = []; s.shots = []; s.beam = 0; s.shake = 1.4; s.phase = end ? 'clear' : 'won'; s.time = 4.5;
    burst(e.x, e.y, e.boss ? 130 : 70, r.color, e.boss ? 420 : 300); burst(e.x, e.y, 30, '#fff', 220); Sound.play('boom');
    on.beat?.(e, end);
  }

  // ---- 描画 ----
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  function text(t, x, y, size, fill, line = '#0b3a5e', align = 'center') {
    g.font = `900 ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = size * 0.26; g.strokeStyle = line; g.strokeText(t, x, y); g.fillStyle = fill; g.fillText(t, x, y);
  }
  function gauge(x, y, w, h, v, color) {
    rr(x - 3, y - 3, w + 6, h + 6, h / 2 + 3); g.fillStyle = '#fff'; g.fill();
    rr(x, y, w, h, h / 2); g.fillStyle = '#23405a'; g.fill();
    if (v > 0) { g.save(); g.clip(); g.fillStyle = color; g.fillRect(x, y, w * v, h); g.fillStyle = '#ffffff55'; g.fillRect(x, y, w * v, h * 0.4); g.restore(); }
  }
  function drawBeam() {
    const e = s.enemy, t = s.beam / SPECIAL.time, w = 74 * Math.min(1, t * 6, (1 - t) * 8 + 0.15) * (calm.matches ? 1 : 1 + Math.sin(s.t * 50) * 0.06);
    const x0 = s.x, y0 = s.y - 34, x1 = e.x, y1 = e.y;
    ['#ff5a4d', '#ff9f3d', '#ffe14d', '#6fe08a', '#5bb8ff', '#b07bff', '#ffffff'].forEach((c, i) => {
      const k = w * (1 - i * 0.13); g.fillStyle = c; g.beginPath(); g.moveTo(x0 - k * 0.22, y0); g.lineTo(x1 - k, y1); g.arc(x1, y1, k, Math.PI, 0); g.lineTo(x0 + k * 0.22, y0); g.closePath(); g.fill();
    });
  }
  function drawPlane(x, y) {
    g.save(); g.translate(x, y); g.lineJoin = 'round'; g.strokeStyle = '#0b3a5e'; g.lineWidth = 3;
    g.fillStyle = '#ffb14a'; g.beginPath(); g.ellipse(0, 31, 5, 9 + Math.sin(s.t * 40) * 4, 0, 0, 7); g.fill();
    const part = (color, pts) => { g.fillStyle = color; g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.stroke(); g.fill(); };
    part('#e8392f', [[-6, -6], [-34, 12], [-34, 20], [0, 13], [34, 20], [34, 12], [6, -6]]);
    part('#e8392f', [[-4, 18], [-15, 28], [0, 26], [15, 28], [4, 18]]);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -34); g.bezierCurveTo(12, -20, 9, 14, 4, 29); g.lineTo(-4, 29); g.bezierCurveTo(-9, 14, -12, -20, 0, -34); g.stroke(); g.fill();
    g.fillStyle = '#39b8ea'; g.beginPath(); g.ellipse(0, -10, 4.5, 8, 0, 0, 7); g.fill();
    g.restore();
  }
  function draw() {
    const region = REGIONS[s.stage], boss = region.boss, e = s.enemy;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const sea = g.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, s.theme.sky[0]); sea.addColorStop(1, s.theme.sky[1]);
    g.fillStyle = sea; g.fillRect(0, 0, W, H);
    if (s.shake && !calm.matches) g.translate(rand(-5, 5) * s.shake, rand(-5, 5) * s.shake);
    for (const p of s.props) { g.save(); g.translate(p.x, p.y); p.art(g, p.r, p.k); g.restore(); }
    g.lineCap = 'butt';

    if (s.phase === 'intro' || s.phase === 'fight' || s.phase === 'lose') {
      const { normal, flash, pad } = e.sprite, w = e.shape.w + pad * 2, h = e.shape.h + pad * 2, x = e.x - w / 2, y = e.y - h / 2;
      g.fillStyle = '#06274a40'; g.save(); g.translate(e.x + 14, e.y + 34); g.fill(e.shape.path); g.restore();
      g.drawImage(normal, x, y, w, h);
      if (e.flash || e.charge) { g.globalAlpha = Math.max(e.flash * 0.65, e.charge * 0.55); g.drawImage(flash, x, y, w, h); g.globalAlpha = 1; }
      const top = e.y - e.shape.h / 2, gw = boss ? 270 : 180;
      text(e.pref.kana, e.x, top - 50, boss ? 46 : 38, '#fff');
      gauge(e.x - gw / 2, top - 23, gw, 12, e.hp / e.max, e.hp > e.max / 3 ? '#ff5a4d' : '#ffb02e');
    }
    g.fillStyle = '#fff27a';
    for (const b of s.shots) { rr(b.x - 4, b.y - 12, 8, 22, 4); g.fill(); }
    for (const b of s.bullets) {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, b.r + 2, 0, 7); g.fill();
      g.lineWidth = 2.5; g.strokeStyle = '#e8392f'; g.stroke();
      if (b.icon.complete) g.drawImage(b.icon, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    for (const b of s.bits) { g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = b.color; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if (s.beam > 0) drawBeam();
    if (s.power >= SPECIAL.need && s.phase !== 'lose') { // たまったら光の輪
      g.strokeStyle = '#ffe14d'; g.lineWidth = 4; g.globalAlpha = 0.6 + Math.sin(s.t * 8) * 0.3; g.beginPath(); g.arc(s.x, s.y, 44, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    if (s.phase !== 'lose' && !(s.safe && !s.beam && Math.floor(s.t * 12) % 2)) drawPlane(s.x, s.y);

    // 画面の上と下の表示
    g.setTransform(scale, 0, 0, scale, 0, 0);
    text(region.name + (boss ? '' : '地方'), 16, 26, 20, '#fff', '#0b3a5e', 'left');
    region.prefs.forEach((_, i) => {
      g.beginPath(); g.arc(24 + i * 20, 52, 7, 0, 7); g.fillStyle = i < s.index || s.phase === 'won' && i === s.index || s.phase === 'clear' ? '#ffe14d' : i === s.index ? '#fff' : '#ffffff45'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0b3a5e'; g.stroke();
    });
    if (s.phase === 'fight') { // 今とんでくる名産品の名前
      const now = e.goods.map(p => p.name).join('・');
      text(`${e.pref.kana}の ${e.pref.label}`, 16, 718, 14, '#fff', '#0b3a5e', 'left');
      text(now, 16, 739, 20, '#ffe14d', '#0b3a5e', 'left');
    }
    text('体力', 36, 772, 20, '#fff');
    gauge(68, 762, 276, 20, s.shown / HP, s.hp > 50 ? '#5fe06a' : s.hp > 25 ? '#ffd23e' : '#ff5a4d');
  }
  function loop(now) {
    if (!s) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!s.paused) update(dt);
    if (s) { draw(); raf = requestAnimationFrame(loop); }
  }

  function resize() {
    const b = cv.getBoundingClientRect(); if (!b.width) return;
    const d = Math.min(3, devicePixelRatio || 1); cv.width = Math.round(b.width * d); cv.height = Math.round(b.height * d); scale = cv.width / W;
  }
  function init(canvas, handlers) {
    cv = canvas; g = cv.getContext('2d'); on = handlers;
    const at = ev => { const b = cv.getBoundingClientRect(); return [(ev.clientX - b.left) * W / b.width, (ev.clientY - b.top) * H / b.height]; };
    let drag = null;
    cv.addEventListener('pointerdown', ev => { if (ev.pointerType === 'mouse' && ev.button === 0) special(); });
    cv.addEventListener('pointerdown', ev => { if (s && ev.pointerType !== 'mouse') { const [x, y] = at(ev); drag = { id: ev.pointerId, x, y }; s.tx = s.x; s.ty = s.y; cv.setPointerCapture(ev.pointerId); } });
    cv.addEventListener('pointermove', ev => {
      if (!s || s.paused) return;
      const [x, y] = at(ev);
      if (ev.pointerType === 'mouse') { s.tx = x; s.ty = y; }
      else if (drag && drag.id === ev.pointerId) { // 指を動かした分だけ動く（指で自分がかくれない）
        s.tx = clamp(s.tx + (x - drag.x) * 1.25, 26, W - 26); s.ty = clamp(s.ty + (y - drag.y) * 1.25, 480, 676); drag.x = x; drag.y = y;
      }
    });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { drag = null; });
    addEventListener('keydown', ev => { if (s && /^(Arrow|Key[WASD]$)/.test(ev.code)) { keys.add(ev.code); if (!s.paused) ev.preventDefault(); } });
    addEventListener('keydown', ev => { if (s && !s.paused && ev.code === 'Space' && (s.phase === 'fight' || s.phase === 'intro' || s.phase === 'won')) { ev.preventDefault(); if (!ev.repeat) special(); } });
    addEventListener('keyup', ev => keys.delete(ev.code));
    addEventListener('blur', () => keys.clear()); // 他のウィンドウに移ると keyup が来ないので、おしっぱなしを防ぐ
    new ResizeObserver(resize).observe(cv);
  }
  return { init, start, retry, stop, pause, makeShape, inside, special, step: update, get state() { return s; } };
})();
