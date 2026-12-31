// ステージごとの背景。海 → 草原 → さばく → もみじ → 雪山 → 夜のまち → 夕やけ雲 → 宇宙 と進む。
// sky: 上と下の色 / frame: 画面の外の色 / items: 流れてくる物（draw は中心 0,0 で描く）
{
  const circle = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
  const curve = (g, c, w, a, b, y) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(-a, 0); g.quadraticCurveTo(b, y, a, 0); g.stroke(); };
  const cloud = (c, u = 1) => (g, r) => { r *= u; g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.arc(r, r * 0.15, r * 0.75, 0, 7); g.arc(-r, r * 0.2, r * 0.7, 0, 7); g.fill(); };
  const tree = (a, b) => (g, r, k) => { circle(g, '#00000026', r * 0.25, r * 0.3, r); circle(g, a[k % a.length], 0, 0, r); circle(g, b, -r * 0.3, -r * 0.3, r * 0.42); };
  // [個数, 速さ, 最小の大きさ, 最大の大きさ, 描き方]
  window.THEMES = {
    sea: { sky: ['#0b72b5', '#23b3d6'], frame: '#07406b', items: [[26, 36, 8, 23, (g, r) => curve(g, '#ffffff40', 3, r, 0, -12)], [5, 75, 26, 46, cloud('#ffffff26')]] },
    grass: { sky: ['#5dae45', '#8fcf57'], frame: '#2c6b2a', items: [
      [26, 45, 5, 9, (g, r) => { g.strokeStyle = '#3f8a34'; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-r, -r); g.lineTo(0, r * 0.6); g.lineTo(0, -r * 1.3); g.moveTo(0, r * 0.6); g.lineTo(r, -r); g.stroke(); }],
      [16, 45, 3, 5, (g, r, k) => { for (let i = 0; i < 5; i++) circle(g, ['#ffffff', '#ffd1e3', '#fff0a0'][k % 3], Math.cos(i * 1.257) * r, Math.sin(i * 1.257) * r, r * 0.7); circle(g, '#f2a61f', 0, 0, r * 0.6); }],
      [8, 45, 18, 32, tree(['#3f9440', '#4aa348'], '#6cc05b')], [3, 85, 26, 44, cloud('#ffffff38')]] },
    sand: { sky: ['#d9a14e', '#efcb83'], frame: '#8a5c22', items: [
      [18, 45, 40, 110, (g, r) => curve(g, '#b97f3560', 4, r, 0, -r * 0.35)], [22, 45, 12, 26, (g, r) => curve(g, '#fff0c070', 3, r, 0, -7)],
      [7, 45, 6, 14, (g, r) => { circle(g, '#7d552455', r * 0.3, r * 0.3, r); circle(g, '#b08250', 0, 0, r); circle(g, '#cfa26c', -r * 0.3, -r * 0.3, r * 0.4); }]] },
    maple: { sky: ['#8c5a2b', '#b57a38'], frame: '#4e2d12', items: [
      [22, 45, 20, 38, tree(['#d9482b', '#e8792c', '#efab35', '#c23a2c'], '#ffffff2e')],
      [18, 95, 4, 7, (g, r, k) => { g.rotate(k); poly(g, ['#ffd23e', '#ff7a45'][k % 2], [0, -r * 1.5], [r * 0.5, -r * 0.4], [r * 1.5, -r * 0.3], [r * 0.6, r * 0.4], [0, r * 1.5], [-r * 0.6, r * 0.4], [-r * 1.5, -r * 0.3], [-r * 0.5, -r * 0.4]); }]] },
    snow: { sky: ['#6f9cc7', '#a9c9e2'], frame: '#3c5f86', items: [
      [11, 45, 40, 74, (g, r) => { poly(g, '#5d7fa6', [-r, r * 0.6], [0, -r * 0.8], [r, r * 0.6]); poly(g, '#4a698e', [0, -r * 0.8], [r, r * 0.6], [r * 0.15, r * 0.6]); poly(g, '#fff', [0, -r * 0.8], [r * 0.42, -r * 0.2], [r * 0.18, -r * 0.3], [0, -r * 0.05], [-r * 0.2, -r * 0.3], [-r * 0.42, -r * 0.2]); }],
      [40, 110, 1.5, 4, (g, r) => circle(g, '#ffffffd0', 0, 0, r)]] },
    city: { sky: ['#1a2145', '#343a6b'], frame: '#0e1330', items: [
      [16, 45, 24, 44, (g, r, k) => { g.fillStyle = '#0c1028'; g.fillRect(-r * 0.7 + 5, -r + 6, r * 1.4, r * 2); g.fillStyle = ['#4a5288', '#3f4a7c', '#565a94'][k % 3]; g.fillRect(-r * 0.7, -r, r * 1.4, r * 2);
        for (let i = 0; i < 12; i++) { g.fillStyle = (k * 7 + i * 5) % 4 ? '#ffd97a' : '#2a305c'; g.fillRect(-r * 0.5 + (i % 3) * r * 0.38, -r * 0.8 + (i >> 2 | 0) * r * 0.55 + (i % 4) * r * 0.1, r * 0.22, r * 0.2); } }],
      [16, 130, 2, 3, (g, r, k) => { circle(g, k % 2 ? '#fff4c0' : '#ff6a5a', -r * 1.6, 0, r); circle(g, k % 2 ? '#fff4c0' : '#ff6a5a', r * 1.6, 0, r); }]] },
    sunset: { sky: ['#5a3f8f', '#f08a5c'], frame: '#38245f', items: [[14, 45, 34, 66, cloud('#ffc3a03d')], [10, 85, 28, 52, cloud('#ffe3c855')], [14, 45, 1.2, 2.4, (g, r) => circle(g, '#fff6d8', 0, 0, r)]] },
    space: { sky: ['#0a0a2a', '#2a1650'], frame: '#05051a', items: [
      [60, 30, 0.8, 2.2, (g, r) => circle(g, '#ffffff', 0, 0, r)], [16, 80, 1.6, 3, (g, r, k) => circle(g, ['#9fdcff', '#ffd9a0', '#ffb0d8'][k % 3], 0, 0, r)],
      [3, 45, 18, 38, (g, r, k) => { const c = [['#e2894f', '#f3b07c'], ['#4f9fd6', '#86c6ee'], ['#a874cf', '#cfa3ec']][k % 3]; circle(g, c[0], 0, 0, r); circle(g, c[1], -r * 0.28, -r * 0.28, r * 0.5); g.strokeStyle = '#ffffff80'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, r * 1.7, r * 0.4, -0.35, 0.35, 2.8); g.stroke(); }]] },
  };
}
