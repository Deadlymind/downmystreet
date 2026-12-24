// Every sound is made here, from noise and simple tones.

/** The tune of the rafts, in eighths; 0 is a rest. It is older than anybody up there knows. */
export const TUNE = [587, 0, 740, 880, 740, 587, 494, 0, 587, 740, 587, 494, 587, 0, 494, 440, 494, 587, 660, 0, 554, 440, 554, 660];

export class Sound {
  constructor() {
    this.on = true;
    this.ctx = null;
    this.under = 1;
    this.layers = 0;
    // For a video the sound does not wait for the time to pass: then this is the second of the film it belongs to.
    this.clock = null;
  }

  get now() {
    return this.clock ?? this.ctx.currentTime;
  }

  start(given) {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!given && !Context) return;
    const ctx = (this.ctx = given ?? new Context());
    this.master = ctx.createGain();
    this.master.gain.value = this.on ? 0.8 : 0;
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -20;
    press.knee.value = 12;
    press.ratio.value = 4;
    press.attack.value = 0.004;
    press.release.value = 0.24;
    // A soft edge, so nothing ever cracks in the headphones.
    const half = ctx.createGain();
    half.gain.value = 0.5;
    const edge = ctx.createWaveShaper();
    edge.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const v = (i / 1024 - 1) * 2;
      const size = Math.abs(v);
      return size < 0.6 ? v : Math.sign(v) * (0.6 + 0.36 * Math.tanh((size - 0.6) / 0.36));
    });
    this.master.connect(press).connect(half).connect(edge).connect(ctx.destination);
    this.last = edge;
    // A big dark hall for everything under water.
    const long = ctx.sampleRate * 3.6;
    const hall = ctx.createBuffer(2, long, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = hall.getChannelData(c);
      let low = 0;
      for (let i = 0; i < long; i++) {
        const t = i / long;
        low += ((Math.random() * 2 - 1) * (1 - t) ** 3.2 - low) * (0.5 - t * 0.42);
        data[i] = low;
      }
    }
    this.hall = ctx.createConvolver();
    this.hall.buffer = hall;
    const back = ctx.createGain();
    back.gain.value = 0.9;
    this.hall.connect(back).connect(this.master);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let brown = 0;
    this.noise = noise;
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const deep = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
    const d = deep.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = brown * 3.4;
    }
    const loop = (buffer, rate = 1) => {
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      node.playbackRate.value = rate;
      node.start();
      return node;
    };
    const chain = (...nodes) => nodes.reduce((a, b) => (a.connect(b), b));
    const filter = (type, f, q = 0.7) => {
      const node = ctx.createBiquadFilter();
      node.type = type;
      node.frequency.value = f;
      node.Q.value = q;
      return node;
    };
    const gain = (v) => {
      const node = ctx.createGain();
      node.gain.value = v;
      return node;
    };
    Object.assign(this, { chain, filter, gain, loop });
    this.deepBed = gain(0);
    chain(loop(deep), filter("lowpass", 240), this.deepBed);
    // A little of it higher up, for small loudspeakers.
    chain(loop(noise, 0.5), filter("bandpass", 430, 0.6), gain(0.14), this.deepBed, this.master);
    // Waves above.
    this.seaBed = gain(0);
    const swell = gain(0.5);
    const slow = ctx.createOscillator();
    slow.frequency.value = 0.13;
    const amount = gain(0.32);
    chain(slow, amount, swell.gain);
    slow.start();
    chain(loop(noise, 0.7), filter("bandpass", 520, 0.4), swell, this.seaBed, this.master);
    // The engine: two low tones and the beat of the propeller.
    this.engine = gain(0);
    this.engineLow = filter("lowpass", 190, 1.2);
    this.tones = [43, 43.7, 86.5].map((f, i) => {
      const tone = ctx.createOscillator();
      tone.type = i === 2 ? "triangle" : "sawtooth";
      tone.frequency.value = f;
      const own = gain(i === 2 ? 0.25 : 0.5);
      chain(tone, own, this.engineLow);
      tone.start();
      return [tone, f];
    });
    const beat = gain(0.7);
    this.prop = ctx.createOscillator();
    this.prop.frequency.value = 7;
    const beatDepth = gain(0.3);
    chain(this.prop, beatDepth, beat.gain);
    this.prop.start();
    chain(this.engineLow, beat, this.engine, this.master);
    // The water it pushes back, in the same beat.
    this.whirr = gain(0);
    this.whirrBand = filter("bandpass", 500, 1.1);
    const chop = gain(0.6);
    beatDepth.connect(chop.gain);
    chain(loop(noise, 0.9), this.whirrBand, chop, this.whirr, this.master);
    // The Night Bus: something idling, far too large.
    this.beast = gain(0);
    const growl = ctx.createOscillator();
    growl.type = "sawtooth";
    growl.frequency.value = 31;
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 5.1;
    const wide = gain(5);
    chain(wobble, wide, growl.frequency);
    wobble.start();
    growl.start();
    const hum = ctx.createOscillator();
    hum.type = "triangle";
    hum.frequency.value = 62.5;
    hum.start();
    const throat = filter("lowpass", 170, 1);
    growl.connect(throat);
    hum.connect(throat);
    chain(throat, gain(0.34), this.beast);
    // Its rattle, which a small loudspeaker can play too.
    const rattle = gain(1.5);
    const shake = gain(0.9);
    chain(wobble, shake, rattle.gain);
    chain(growl, filter("bandpass", 330, 1.8), rattle, this.beast);
    this.beast.connect(this.master);
    this.beast.connect(this.hall);
    // The evening the sea came: a rumble in the ground, then rushing water.
    this.rumble = gain(0);
    chain(loop(deep, 0.8), filter("lowpass", 110), gain(2.2), this.rumble, this.master);
    chain(loop(noise, 0.35), filter("bandpass", 210, 0.7), gain(0.3), this.rumble);
    this.rush = gain(0);
    this.rushBand = filter("bandpass", 900, 0.45);
    chain(loop(noise, 0.8), this.rushBand, this.rush, this.master);
    chain(loop(noise, 1.3), filter("highpass", 2600), gain(0.22), this.rush);
    this.nextBubble = 0;
    this.nextWhale = ctx.currentTime + 7;
    this.nextNote = 0;
    this.step = 0;
  }

  mute(off) {
    this.on = !off;
    if (this.ctx) this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }

  tone(f, { at = 0, long = 0.6, loud = 0.2, type = "sine", to = f, attack = 0.006, wet = 0.4, low = 0 } = {}) {
    if (!this.ctx) return;
    const { ctx } = this;
    const t = this.now + at;
    const tone = ctx.createOscillator();
    tone.type = type;
    tone.frequency.setValueAtTime(f, t);
    if (to !== f) tone.frequency.exponentialRampToValueAtTime(to, t + long);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    let out = g;
    tone.connect(g);
    if (low) {
      out = this.filter("lowpass", low);
      g.connect(out);
    }
    const dry = this.gain(1 - wet * 0.6);
    out.connect(dry).connect(this.master);
    const send = this.gain(wet);
    out.connect(send).connect(this.hall);
    tone.start(t);
    tone.stop(t + long + 0.05);
  }

  burst({ at = 0, long = 0.5, loud = 0.3, from = 800, to = 200, type = "lowpass", wet = 0.3, q = 0.8 } = {}) {
    if (!this.ctx) return;
    const { ctx } = this;
    const t = this.now + at;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const f = this.filter(type, from, q);
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + long);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    source.connect(f).connect(g);
    g.connect(this.master);
    const send = this.gain(wet);
    g.connect(send).connect(this.hall);
    source.start(t, Math.random() * 3);
    source.stop(t + long + 0.05);
  }

  ping() {
    this.tone(1240, { to: 1205, long: 1.7, loud: 0.22, wet: 0.9 });
    this.tone(2480, { to: 2410, long: 0.5, loud: 0.05, wet: 0.9 });
  }
  answer(delay, i = 0) {
    const f = [784, 659, 880, 587][i % 4];
    this.tone(f, { at: delay, long: 1.5, loud: 0.13, wet: 0.9 });
    this.tone(f * 2.76, { at: delay, long: 0.5, loud: 0.035, wet: 0.9 });
  }
  pick() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, { at: i * 0.09, long: 1.3, loud: 0.16, type: "triangle", wet: 0.7 }));
  }
  deliver(i) {
    const root = [262, 294, 330, 392, 440, 523, 587][i % 7];
    [1, 1.25, 1.5, 2, 2.5].forEach((k, n) => this.tone(root * k, { at: n * 0.07, long: 2.4, loud: 0.12, type: "triangle", wet: 0.5 }));
  }
  splash() {
    this.burst({ long: 1.5, loud: 0.6, from: 3800, to: 240, wet: 0.5 });
    this.burst({ at: 0.05, long: 0.7, loud: 0.5, from: 900, to: 120, wet: 0.5 });
    for (let i = 0; i < 10; i++) this.bubble(0.15 + Math.random() * 0.9);
  }
  bubble(at = 0) {
    const f = 260 + Math.random() * 620;
    this.tone(f, { at, to: f * 1.7, long: 0.09 + Math.random() * 0.06, loud: 0.055, wet: 0.5 });
  }
  bump(hard) {
    this.tone(92, { to: 46, long: 0.32, loud: Math.min(0.5, 0.1 + hard * 0.05), wet: 0.6 });
    this.tone(410 + Math.random() * 90, { long: 0.5, loud: Math.min(0.24, 0.08 + hard * 0.025), type: "triangle", wet: 0.8 });
  }
  lamp(on) {
    this.burst({ long: 0.045, loud: 0.6, from: 3200, to: 1500, wet: 0.2 });
    this.tone(on ? 1900 : 1200, { long: 0.06, loud: 0.14, wet: 0.2 });
  }
  hunt() {
    this.tone(64, { to: 118, long: 2.6, loud: 0.4, type: "sawtooth", attack: 0.8, wet: 0.9, low: 260 });
    this.tone(67, { to: 111, long: 2.8, loud: 0.3, type: "sawtooth", attack: 1, wet: 0.9, low: 240 });
  }
  bite() {
    this.burst({ long: 1.1, loud: 0.9, from: 700, to: 60, wet: 0.7 });
    this.tone(70, { to: 28, long: 1.2, loud: 0.8, type: "square", wet: 0.6, low: 190 });
    for (let i = 0; i < 16; i++) this.bubble(0.1 + Math.random() * 1.6);
  }
  /** An old car wakes up: two tones that never quite agreed, through three hundred years of silt. */
  horn(loud) {
    for (const [f, k] of [[349, 1], [437, 0.8], [174, 0.7]]) this.tone(f, { to: f * 0.97, long: 0.62, loud: 0.34 * k * loud, type: "square", attack: 0.02, wet: 0.7, low: 500 + loud * 1300 });
  }
  /** And this is the end of it. */
  crunch(loud) {
    this.burst({ long: 1, loud: 0.95 * loud, from: 2600, to: 80, wet: 0.7 });
    this.tone(190, { to: 44, long: 0.8, loud: 0.5 * loud, type: "sawtooth", wet: 0.7, low: 900 });
    for (let i = 0; i < 6; i++) this.tone(900 + Math.random() * 1700, { at: 0.04 + Math.random() * 0.6, to: 260 + Math.random() * 500, long: 0.25 + Math.random() * 0.5, loud: 0.08 * loud, type: "triangle", wet: 0.8 });
    for (let i = 0; i < 14 * loud; i++) this.bubble(0.1 + Math.random() * 1.5);
  }
  /** Something slips out of the basket. */
  slip() {
    [1047, 784, 587, 440].forEach((f, i) => this.tone(f, { at: 0.2 + i * 0.11, long: 0.7, loud: 0.12, type: "triangle", wet: 0.7 }));
  }
  whale() {
    const t0 = [0, 1.7, 3.0];
    [[190, 320], [310, 170], [240, 420]].forEach(([a, b], i) => {
      this.tone(a, { at: t0[i], to: b, long: 2.3, loud: 0.1, attack: 0.6, wet: 1 });
      this.tone(a * 2.01, { at: t0[i] + 0.05, to: b * 2.01, long: 2, loud: 0.032, attack: 0.7, wet: 1 });
    });
  }
  alarm() {
    this.tone(660, { long: 0.16, loud: 0.19, type: "square", low: 1500, wet: 0.2 });
    this.tone(660, { at: 0.24, long: 0.16, loud: 0.19, type: "square", low: 1500, wet: 0.2 });
  }
  tink() {
    this.tone(2350, { long: 0.16, loud: 0.05, type: "triangle", wet: 0.15 });
    this.tone(3710, { long: 0.09, loud: 0.03, wet: 0.15 });
  }
  /** The horn of the 6:04, three tones that do not belong together. */
  hoot(loud) {
    if (loud <= 0) return;
    for (const [f, k] of [[233, 1], [277, 0.8], [392, 0.5]]) this.tone(f, { to: f * 0.94, long: 1.7, loud: 0.3 * k * loud, type: "sawtooth", attack: 0.09, wet: 0.95, low: 380 + loud * 900 });
    this.burst({ long: 1.4, loud: 0.12 * loud, from: 2600, to: 900, type: "bandpass", wet: 0.8 });
  }
  /** Its wheels are gone. The beat has stayed. */
  wheels(loud) {
    if (loud <= 0) return;
    for (const at of [0, 0.11]) {
      this.tone(74, { at, to: 41, long: 0.2, loud: 0.42 * loud * loud, wet: 0.5 });
      this.burst({ at, long: 0.09, loud: 0.2 * loud * loud, from: 1500, to: 340, type: "bandpass", wet: 0.5 });
    }
  }
  /** The doors open at the platform. */
  chime(loud) {
    [659, 523].forEach((f, i) => this.tone(f, { at: i * 0.42, long: 1.4, loud: 0.17 * loud, type: "triangle", wet: 0.7 }));
    this.burst({ at: 0.9, long: 0.7, loud: 0.16 * loud, from: 1800, to: 500, type: "bandpass", wet: 0.5 });
  }
  /** One foot of the crab on old asphalt. */
  foot(loud) {
    if (loud <= 0) return;
    this.burst({ long: 0.05, loud: 0.62 * loud, from: 2200 + Math.random() * 1200, to: 800, type: "bandpass", wet: 0.35, q: 2 });
    this.tone(210 + Math.random() * 50, { to: 110, long: 0.07, loud: 0.13 * loud, wet: 0.3 });
  }
  /** A trolley full of tins comes down on its wheels. */
  rattle(loud) {
    if (loud <= 0) return;
    for (let i = 0; i < 9; i++) this.tone(900 + Math.random() * 2600, { at: i * 0.045 + Math.random() * 0.03, to: 700, long: 0.1 + Math.random() * 0.16, loud: 0.09 * loud, type: "triangle", wet: 0.4 });
    this.burst({ long: 0.3, loud: 0.34 * loud, from: 3200, to: 700, type: "bandpass", wet: 0.4 });
  }
  /** Eighteen small fish that got a fright, and liked it. */
  giggle(loud) {
    if (loud <= 0) return;
    for (let i = 0; i < 16; i++) {
      const f = 900 + Math.random() * 900;
      this.tone(f, { at: Math.random() * 0.9, to: f * 1.35, long: 0.09, loud: 0.05 * loud, type: "sine", wet: 0.6 });
    }
  }
  /** Fifteen books open at once. */
  flutter(loud) {
    if (loud <= 0) return;
    for (let i = 0; i < 26; i++) this.burst({ at: i * 0.055 + Math.random() * 0.05, long: 0.06, loud: 0.13 * loud * (1 - i / 34), from: 2300 + Math.random() * 1500, to: 700, type: "bandpass", wet: 0.35 });
  }
  /** A brass bell on a leather strap. Every cow has a tone of its own. */
  cowbell(loud, i) {
    const f = [540, 610, 480, 820, 570][i % 5];
    for (const [k, l] of [[1, 1], [1.48, 0.5], [2.7, 0.22]]) this.tone(f * k, { long: 0.5 / k, loud: 0.17 * l * loud, type: "triangle", wet: 0.45 });
  }
  moo(loud) {
    this.tone(128, { to: 92, long: 1.9, loud: 0.2 * loud, type: "sawtooth", attack: 0.35, wet: 0.7, low: 420 });
    this.tone(131, { at: 0.05, to: 94, long: 1.8, loud: 0.12 * loud, type: "triangle", attack: 0.4, wet: 0.7 });
  }
  /** The camera on the boat. */
  shutter() {
    this.burst({ long: 0.03, loud: 0.42, from: 3800, to: 1500, type: "bandpass", wet: 0.1, q: 2 });
    this.burst({ at: 0.09, long: 0.045, loud: 0.32, from: 2400, to: 900, type: "bandpass", wet: 0.1, q: 2 });
    for (let i = 0; i < 7; i++) this.tone(520 + i * 12, { at: 0.16 + i * 0.045, long: 0.03, loud: 0.03, type: "square", wet: 0.1, low: 1800 });
  }
  /** Rails that carry something heavy, still a good way off. */
  hum(loud) {
    if (loud <= 0) return;
    this.tone(61, { to: 88, long: 3.4, loud: 0.3 * loud, type: "sawtooth", attack: 1.4, wet: 0.6, low: 260 });
    this.tone(733, { to: 760, long: 3, loud: 0.035 * loud, type: "sine", attack: 1.6, wet: 0.8 });
  }
  /** The front door on its old hinges. */
  creak(shut = false) {
    for (let i = 0; i < 11; i++) {
      const k = shut ? 1 - i / 10 : i / 10;
      this.tone(118 + 96 * Math.sin(k * 2.6) + Math.random() * 14, { at: i * (shut ? 0.12 : 0.19) + Math.random() * 0.05, to: 150 + 60 * k, long: 0.2 + Math.random() * 0.12, loud: 0.05 + 0.05 * Math.sin(k * 3.1), type: "sawtooth", attack: 0.05, wet: 0.9, low: 760 });
    }
    if (!shut) return;
    this.tone(74, { at: 1.42, to: 52, long: 0.5, loud: 0.34, wet: 0.8 });
    this.burst({ at: 1.42, long: 0.12, loud: 0.3, from: 900, to: 260, wet: 0.7 });
  }
  /** The rubber ring of the eye against wood. */
  tap() {
    this.tone(190 + Math.random() * 60, { to: 120, long: 0.1, loud: 0.12, wet: 0.5 });
  }
  /** A key of the piano, after three hundred years in the sea. */
  key(f) {
    this.tone(f, { long: 2.6, loud: 0.17, type: "triangle", wet: 0.75 });
    this.tone(f * 1.006, { long: 2.2, loud: 0.07, wet: 0.75 });
    this.tone(f * 2.98, { long: 0.5, loud: 0.028, wet: 0.8 });
    this.burst({ long: 0.05, loud: 0.12, from: 700, to: 300, wet: 0.4 });
  }
  /** The rafts answer over the radio. */
  radio() {
    TUNE.forEach((f, i) => {
      if (!f) return;
      this.tone(f, { at: i * 0.265, long: 0.5, loud: 0.09, type: "square", low: 1500, attack: 0.02, wet: 0.08 });
      if (i % 6 === 0) this.tone(f / 2, { at: i * 0.265, long: 0.9, loud: 0.06, type: "triangle", wet: 0.08 });
    });
  }
  /** The eye comes up into the air, or goes under again. */
  dip(up) {
    this.burst({ long: up ? 0.5 : 0.7, loud: 0.26, from: up ? 2400 : 1500, to: up ? 700 : 220, wet: 0.35 });
    for (let i = 0; i < (up ? 4 : 7); i++) this.bubble(0.06 + Math.random() * 0.5);
  }
  drip() {
    const f = 1250 + Math.random() * 900;
    this.tone(f, { to: f * 1.45, long: 0.07, loud: 0.06, wet: 0.9 });
    this.tone(f * 0.52, { at: 0.05, to: f * 0.8, long: 0.09, loud: 0.035, wet: 0.9 });
  }
  /** Six legs and a cup. */
  clicks() {
    for (let i = 0; i < 9; i++) this.tone(2300 + Math.random() * 900, { at: i * 0.07 + Math.random() * 0.03, long: 0.03, loud: 0.05, type: "triangle", wet: 0.3 });
  }
  bloop() {
    this.tone(240, { to: 520, long: 0.16, loud: 0.2, wet: 0.5 });
    this.tone(420, { at: 0.2, to: 190, long: 0.3, loud: 0.2, wet: 0.5 });
    for (let i = 0; i < 6; i++) this.bubble(0.4 + Math.random() * 0.7);
  }
  /** The lid of the tin box. */
  lid() {
    [1730, 2610, 3480].forEach((f, i) => this.tone(f, { at: 0.12 + i * 0.03, to: f * 0.985, long: 0.7 - i * 0.12, loud: 0.06, type: "triangle", wet: 0.5 }));
    this.burst({ at: 0.1, long: 0.3, loud: 0.14, from: 5200, to: 2400, type: "bandpass", wet: 0.4 });
  }
  paper() {
    for (let i = 0; i < 6; i++) this.burst({ at: i * 0.13 + Math.random() * 0.05, long: 0.13, loud: 0.09, from: 6200, to: 3600, type: "bandpass", wet: 0.25 });
  }
  /** The hose reels in. */
  reel(long) {
    this.burst({ long: long + 0.3, loud: 0.2, from: 500, to: 1300, type: "bandpass", wet: 0.4 });
    for (let i = 0; i < long * 11; i++) this.tone(330 + i * 6, { at: i / 11, long: 0.05, loud: 0.05, type: "square", low: 900, wet: 0.3 });
  }
  /** The painted stars. */
  glow() {
    [440, 554, 659, 880, 1109].forEach((f, i) => this.tone(f, { at: i * 0.22, long: 3.4, loud: 0.06, attack: 0.5, wet: 0.95 }));
  }
  /** A voice through an old speaker: rhythm and pitch, no words. */
  voice(text) {
    if (!this.ctx) return 0;
    const { ctx } = this;
    this.burst({ long: 0.12, loud: 0.16, from: 2600, to: 1800, type: "bandpass", wet: 0.05 });
    const words = text.split(/\s+/);
    let t = 0.16;
    for (const word of words) {
      const beats = Math.max(1, Math.round(word.replace(/[^\p{L}]/gu, "").length / 3));
      for (let i = 0; i < beats; i++) {
        const long = 0.075 + Math.random() * 0.06;
        const f = 196 * (1 + (Math.random() - 0.45) * 0.28) * (/[?]$/.test(word) ? 1.25 : /[.]$/.test(word) ? 0.86 : 1);
        const tone = ctx.createOscillator();
        tone.type = "sawtooth";
        const at = this.now + t;
        tone.frequency.setValueAtTime(f, at);
        tone.frequency.linearRampToValueAtTime(f * (0.9 + Math.random() * 0.2), at + long);
        const mouth = this.filter("bandpass", 480 + Math.random() * 900, 4.5);
        const phone = this.filter("highpass", 420);
        const g = this.gain(0);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.46, at + 0.018);
        g.gain.linearRampToValueAtTime(0, at + long);
        this.chain(tone, mouth, phone, g, this.master);
        tone.start(at);
        tone.stop(at + long + 0.02);
        t += long + 0.012;
      }
      t += /[.?!,]$/.test(word) ? 0.24 : 0.045;
      if (t > 7) break;
    }
    this.burst({ at: t + 0.05, long: 0.09, loud: 0.11, from: 2200, to: 1500, type: "bandpass", wet: 0.05 });
    return t;
  }

  /** Keeps the beds, the engine and the music going. */
  update({ under, thrust, beast, playing, layers, film, air = false }) {
    if (!this.ctx) return;
    const t = this.now;
    // In the last air under the ceiling it is quiet, and something drips.
    if (air && t > (this.nextDrip ?? 0)) {
      this.nextDrip = t + 1.4 + Math.random() * 3;
      this.drip();
    }
    const soft = (param, value, time = 0.25) => param.setTargetAtTime(value, t, time);
    soft(this.deepBed.gain, under ? (air ? 0.03 : 0.11) : 0, 0.4);
    soft(this.seaBed.gain, under ? 0 : film?.sea ?? 0.15, 0.4);
    soft(this.engine.gain, playing ? 0.028 + thrust * 0.075 : 0, 0.2);
    soft(this.engineLow.frequency, 130 + thrust * 260, 0.2);
    soft(this.whirr.gain, playing ? thrust * 0.085 : 0, 0.2);
    soft(this.whirrBand.frequency, 340 + thrust * 420, 0.3);
    for (const [tone, f] of this.tones) soft(tone.frequency, f * (0.8 + thrust * 0.5), 0.25);
    soft(this.prop.frequency, 4 + thrust * 12, 0.3);
    soft(this.beast.gain, beast * beast * 0.5, 0.3);
    soft(this.rumble.gain, (film?.rumble ?? 0) * 0.42, 0.35);
    soft(this.rush.gain, (film?.rush ?? 0) * 0.34, 0.25);
    soft(this.rushBand.frequency, 500 + (film?.rush ?? 0) * 900, 0.4);
    if (under && !air && t > this.nextBubble) {
      this.nextBubble = t + 0.5 + Math.random() * 3.2;
      for (let i = 0; i < 1 + Math.random() * 4; i++) this.bubble(i * (0.05 + Math.random() * 0.06));
    }
    if (under && t > this.nextWhale) {
      this.nextWhale = t + 24 + Math.random() * 26;
      this.whale();
    }
    // Up on the rafts somebody is always playing; every lit window adds a player.
    if (!under && layers > 0) {
      if (this.nextNote < t) this.nextNote = t + 0.1;
      while (this.nextNote < t + 0.4) {
        const chords = [
          [147, 220, 294, 370],
          [123, 185, 247, 294],
          [98, 196, 247, 294],
          [110, 220, 277, 330],
        ];
        const bar = Math.floor(this.step / 6) % 4;
        const beat = this.step % 6;
        const chord = chords[bar];
        const at = this.nextNote - t;
        if (beat === 0) this.tone(chord[0], { at, long: 1.5, loud: 0.17, type: "triangle", wet: 0.25 });
        if (layers > 1 && (beat === 2 || beat === 4)) for (const f of chord.slice(1)) this.tone(f, { at, long: 0.32, loud: 0.06, type: "sawtooth", low: 1100, wet: 0.25 });
        const f = TUNE[(this.step + (Math.floor(this.step / 24) % 2) * 6) % 24];
        if (layers > 2 && f) this.tone(f, { at, long: 0.75, loud: 0.12, type: "triangle", attack: 0.03, wet: 0.35 });
        if (layers > 3 && beat % 2 === 1 && f) this.tone(f * 2, { at, long: 0.5, loud: 0.045, wet: 0.5 });
        if (layers > 3 && beat % 3 === 0) this.burst({ at, long: 0.06, loud: 0.06, from: 5200, to: 3000, type: "highpass", wet: 0.1 });
        this.step++;
        this.nextNote += 0.265;
      }
    }
  }
}
