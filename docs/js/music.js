// 八音盒背景音樂：曲子都是公有領域的傳統聖誕歌，聲音由 Web Audio 即時合成（沒有任何錄音檔）。
// 格式：[音名, 拍數]；'-' 是休止符。

const SONG_DATA = {
  // James Lord Pierpont, 1857
  jingle: { bpm: 168, notes: [
    ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', .5], ['E5', 4],
    ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', .5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', .5], ['E5', .5], ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
    ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', .5], ['E5', 4],
    ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', .5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', .5], ['E5', .5], ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4]
  ] },
  // 英國傳統民謠
  wish: { bpm: 150, notes: [
    ['D4', 1], ['G4', 1], ['G4', .5], ['A4', .5], ['G4', .5], ['F#4', .5], ['E4', 1], ['E4', 1], ['E4', 1],
    ['A4', 1], ['A4', .5], ['B4', .5], ['A4', .5], ['G4', .5], ['F#4', 1], ['D4', 1], ['D4', 1],
    ['B4', 1], ['B4', .5], ['C5', .5], ['B4', .5], ['A4', .5], ['G4', 1], ['E4', 1], ['D4', .5], ['D4', .5],
    ['E4', 1], ['A4', 1], ['F#4', 1], ['G4', 2], ['-', 1]
  ] },
  // Franz Xaver Gruber, 1818（以八分音符為一拍）
  silent: { bpm: 200, notes: [
    ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6], ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
    ['D5', 4], ['D5', 2], ['B4', 6], ['C5', 4], ['C5', 2], ['G4', 6],
    ['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2], ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
    ['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2], ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
    ['D5', 4], ['D5', 2], ['F5', 3], ['D5', 1], ['B4', 2], ['C5', 6], ['E5', 6],
    ['C5', 2], ['G4', 2], ['E4', 2], ['G4', 3], ['F4', 1], ['D4', 2], ['C4', 12]
  ] },
  // 威爾斯傳統曲調
  deck: { bpm: 152, notes: [
    ['G4', 1.5], ['F4', .5], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['C4', 1],
    ['D4', .5], ['E4', .5], ['F4', .5], ['D4', .5], ['E4', 1.5], ['D4', .5], ['C4', 1], ['B3', 1], ['C4', 2],
    ['G4', 1.5], ['F4', .5], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['C4', 1],
    ['D4', .5], ['E4', .5], ['F4', .5], ['D4', .5], ['E4', 1.5], ['D4', .5], ['C4', 1], ['B3', 1], ['C4', 2],
    ['D4', 1.5], ['E4', .5], ['F4', 1], ['D4', 1], ['E4', 1.5], ['F4', .5], ['G4', 1], ['D4', 1],
    ['E4', .5], ['F#4', .5], ['G4', 1], ['A4', .5], ['B4', .5], ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 2],
    ['G4', 1.5], ['F4', .5], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['C4', 1],
    ['A4', .5], ['A4', .5], ['A4', .5], ['A4', .5], ['G4', 1.5], ['F4', .5], ['E4', 1], ['D4', 1], ['C4', 2]
  ] },
  // Lowell Mason 改編韓德爾，1839
  joy: { bpm: 120, notes: [
    ['C5', 2], ['B4', 1.5], ['A4', .5], ['G4', 3], ['F4', 1], ['E4', 2], ['D4', 2], ['C4', 3], ['G4', 1],
    ['A4', 3], ['A4', 1], ['B4', 3], ['B4', 1], ['C5', 3], ['C5', 1],
    ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['G4', 1.5], ['F4', .5], ['E4', 1], ['C5', 1],
    ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['G4', 1.5], ['F4', .5], ['E4', 1], ['E4', 1],
    ['E4', 1], ['E4', 1], ['E4', 1], ['E4', .5], ['F4', .5], ['G4', 3], ['F4', .5], ['E4', .5],
    ['D4', 1], ['D4', 1], ['D4', 1], ['D4', .5], ['E4', .5], ['F4', 3], ['E4', .5], ['D4', .5],
    ['C4', 1], ['C5', 2], ['A4', 1], ['G4', 1.5], ['F4', .5], ['E4', 1], ['F4', 1], ['E4', 2], ['D4', 2], ['C4', 4]
  ] }
};

const SEMI = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 };
function freq(n) {
  const m = n.match(/^([A-G]#?)(\d)$/);
  return 440 * Math.pow(2, (SEMI[m[1]] + (Number(m[2]) - 4) * 12) / 12);
}

class MusicBox {
  constructor() { this.ctx = null; this.song = 'none'; this.playing = false; this.timer = null; this.voice = null; }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.bus = this.ctx.createGain();
    this.bus.gain.value = .22;
    // 簡單的回音，讓聲音比較溫暖
    const delay = this.ctx.createDelay(); delay.delayTime.value = .23;
    const fb = this.ctx.createGain(); fb.gain.value = .28;
    const wet = this.ctx.createGain(); wet.gain.value = .35;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(this.ctx.destination);
    this.bus.connect(this.ctx.destination); this.bus.connect(delay);
  }

  note(out, f, t, dur) {
    const c = this.ctx;
    [[1, .7, 'sine'], [2, .18, 'sine'], [3.01, .06, 'triangle']].forEach(([mul, amp, type]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = f * mul;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + .006);
      g.gain.exponentialRampToValueAtTime(.0008, t + Math.max(.5, dur * 1.6));
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + Math.max(.6, dur * 1.7));
    });
  }

  play(song) {
    this.stop();
    if (!SONG_DATA[song]) return;
    this.ensure();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.song = song; this.playing = true;
    // 每次播放用一條新的音量線，停止時整條淡出，不會跟下一首疊在一起
    const voice = this.voice = this.ctx.createGain();
    voice.connect(this.bus);
    const data = SONG_DATA[song];
    const beat = 60 / data.bpm;
    let t = this.ctx.currentTime + .1;
    const loop = () => {
      if (this.voice !== voice) return;
      // 一次只排程約 4 秒內的音符
      const until = this.ctx.currentTime + 4;
      while (t < until) {
        const [n, b] = data.notes[this.idx % data.notes.length];
        if (n !== '-') this.note(voice, freq(n), t, b * beat);
        t += b * beat;
        this.idx++;
        if (this.idx % data.notes.length === 0) t += beat * 2;     // 每輪之間停兩拍
      }
      this.timer = setTimeout(loop, 1500);
    };
    this.idx = 0;
    loop();
  }

  stop() {
    this.playing = false;
    clearTimeout(this.timer);
    const v = this.voice;
    this.voice = null;
    if (v && this.ctx) {
      const now = this.ctx.currentTime;
      v.gain.setValueAtTime(1, now);
      v.gain.linearRampToValueAtTime(0, now + .25);
      setTimeout(() => v.disconnect(), 400);
    }
  }
}

export const music = new MusicBox();
export const SONG_IDS = Object.keys(SONG_DATA);
