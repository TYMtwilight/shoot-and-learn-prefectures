// 進み具合の保存。保存できない環境でも、開いている間は遊べる。
window.Save = (() => {
  const KEY = 'todofuken-shooter-v1';
  const data = { beaten: [], cleared: [], sound: true };
  try {
    const d = JSON.parse(localStorage.getItem(KEY)) || {};
    if (Array.isArray(d.beaten)) data.beaten = d.beaten.filter(c => PREFS[c]);
    if (Array.isArray(d.cleared)) data.cleared = d.cleared.filter(id => REGIONS.some(r => r.id === id));
    if (typeof d.sound === 'boolean') data.sound = d.sound;
  } catch { /* 保存なしで続ける */ }
  const write = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 保存なしで続ける */ } };
  const add = (list, v) => { if (!list.includes(v)) { list.push(v); write(); } };
  return {
    isBeaten: c => data.beaten.includes(c),
    isCleared: id => data.cleared.includes(id),
    count: () => data.beaten.length,
    beat: c => add(data.beaten, c),
    clear: id => add(data.cleared, id),
    get sound() { return data.sound; },
    set sound(v) { data.sound = v; write(); },
  };
})();
