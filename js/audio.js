// 効果音・音楽（Web Audio で合成）と、県名の読み上げ。
window.Sound = (() => {
  let ac = null, master = null, timer = 0, song = null, step = 0, nextAt = 0;
  const synth = window.speechSynthesis;
  const NOTE = n => 440 * 2 ** ((n - 69) / 12);
  const SONGS = {
    battle: { beat: 0.17, lead: [72, 0, 76, 79, 0, 76, 74, 0, 77, 0, 81, 79, 77, 0, 74, 0, 71, 0, 74, 79, 0, 74, 72, 76, 79, 0, 76, 0, 72, 0, 0, 0], bass: [48, 55, 53, 57, 55, 50, 48, 55] },
    boss: { beat: 0.145, lead: [69, 69, 0, 72, 0, 71, 69, 0, 65, 65, 0, 69, 0, 67, 65, 0, 62, 62, 0, 65, 0, 69, 74, 0, 76, 0, 74, 71, 68, 0, 71, 0], bass: [45, 45, 41, 41, 38, 38, 40, 40] },
  };

  function unlock() { // 最初の操作のときに呼ぶ
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = Save.sound ? 0.5 : 0; master.connect(ac.destination);
      }
      if (ac.state === 'suspended') ac.resume();
    } catch { ac = null; }
  }
  function tone(type, from, to, len, vol, at = ac.currentTime) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + len);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(g).connect(master); o.start(at); o.stop(at + len);
  }
  function noise(len, vol, cut) {
    const b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol;
    s.connect(f).connect(g).connect(master); s.start();
  }
  const FX = {
    hit: () => tone('square', 520, 300, 0.05, 0.05),
    fire: () => tone('triangle', 300, 110, 0.18, 0.22),
    hurt: () => { noise(0.25, 0.4, 900); tone('sawtooth', 220, 70, 0.3, 0.2); },
    boom: () => { noise(0.8, 0.7, 700); tone('triangle', 160, 35, 0.7, 0.5); },
    beam: () => { noise(1.4, 0.35, 2600); tone('sawtooth', 180, 1100, 1.3, 0.16); tone('square', 90, 420, 1.5, 0.12); },
    ready: () => [76, 83, 88].forEach((n, i) => tone('triangle', NOTE(n), NOTE(n), 0.16, 0.22, ac.currentTime + i * 0.08)),
    button: () => tone('triangle', 620, 880, 0.09, 0.2),
    lose: () => [67, 64, 60, 55].forEach((n, i) => tone('triangle', NOTE(n), NOTE(n), 0.28, 0.3, ac.currentTime + i * 0.2)),
    clear: () => [72, 76, 79, 84, 79, 84].forEach((n, i) => tone('square', NOTE(n), NOTE(n), 0.24, 0.12, ac.currentTime + i * 0.13)),
    warn: () => [0, 1, 2].forEach(i => tone('sawtooth', 330, 210, 0.4, 0.14, ac.currentTime + i * 0.55)),
  };
  function schedule() {
    if (!song || !ac) return;
    if (nextAt < ac.currentTime) nextAt = ac.currentTime + 0.05;
    while (nextAt < ac.currentTime + 0.25) {
      const n = song.lead[step % song.lead.length];
      if (n) tone('square', NOTE(n), NOTE(n), song.beat * 1.3, 0.035, nextAt);
      if (step % 2 === 0) { const b = song.bass[(step >> 2) % song.bass.length]; tone('triangle', NOTE(b), NOTE(b), song.beat * 1.7, 0.14, nextAt); }
      step++; nextAt += song.beat;
    }
  }
  return {
    unlock,
    play(name) { if (ac && Save.sound) FX[name](); },
    music(name) { clearInterval(timer); song = SONGS[name] || null; step = 0; nextAt = 0; if (song) timer = setInterval(schedule, 80); },
    pauseMusic(p) { clearInterval(timer); if (!p && song) timer = setInterval(schedule, 80); },
    speak(text) {
      if (!synth || !Save.sound) return;
      try {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text), v = synth.getVoices().find(v => v.lang.replace('_', '-').startsWith('ja'));
        u.lang = 'ja-JP'; u.rate = 0.95; if (v) u.voice = v;
        synth.speak(u);
      } catch { /* 読み上げなしで続ける */ }
    },
    toggle() {
      Save.sound = !Save.sound;
      if (master) master.gain.value = Save.sound ? 0.5 : 0;
      if (!Save.sound && synth) synth.cancel();
    },
  };
})();
