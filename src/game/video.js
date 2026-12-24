// The evening the sea came as a video. Every picture is drawn for itself, so it runs smoothly even where the game does not.
import { mp4, pictures, sound as track } from "./mp4.js";
import { Sound } from "./sound.js";

const FPS = 30;
const RATE = 48000;
/** How long the last picture stands, with the way to the game on it. */
const LAST = 4.4;
const HOME = "downmystreet.deadlymind.com";
const LIVE = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
const street = (size, weight = 700) => `${weight} ${size}px 'Alumni Sans','Segoe UI','Hiragino Sans','Noto Sans',sans-serif`;
const plain = (size, weight = 500) => `${weight} ${size}px 'Atkinson Next','Segoe UI','Hiragino Sans','Noto Sans',sans-serif`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Whether this browser can write a video at all. */
export const canFilm = () => !!window.VideoEncoder || (!!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream);

/** What it can write picture by picture. Without that, it films what it sees at normal speed. */
async function formats([width, height]) {
  if (!window.VideoEncoder || !window.AudioEncoder || !window.OfflineAudioContext) return null;
  const first = async (Encoder, list) => {
    for (const config of list) if (await Encoder.isConfigSupported(config).then((answer) => answer.supported, () => false)) return config;
    return null;
  };
  const bitrate = Math.round((width * height * FPS) / 9.5);
  const video = await first(VideoEncoder, ["avc1.640028", "avc1.4d0028", "avc1.420028"].map((codec) => ({ codec, width, height, bitrate, framerate: FPS, latencyMode: "quality", avc: { format: "avc" } })));
  const audio = await first(AudioEncoder, ["mp4a.40.2", "opus"].map((codec) => ({ codec, sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 })));
  return video && audio && { video, audio };
}

/** The words of the film, drawn into the picture: a street sign, a line, and at the end where to find the game. */
class Words {
  constructor(pen, w, h) {
    Object.assign(this, { pen, w, h, u: Math.min(w, h) / 1080, tall: h > w, sign: "", signAt: -9, line: "", lineAt: -9, lineOn: false, last: Infinity });
  }

  set(t, { sign, line }) {
    if (sign !== undefined && sign !== this.sign) [this.sign, this.signAt] = [sign, t];
    if (line === undefined || line === (this.lineOn ? this.line : "")) return;
    if (line) this.line = line;
    this.lineOn = !!line;
    this.lineAt = t;
  }

  /** An enamel sign that turns into place. Returns where it ends. */
  plate(text, x, y, size, turned, middle) {
    const { pen, w, u } = this;
    pen.font = street(size);
    const room = w - 2 * (middle ? 60 * u : x) - size * 1.3;
    const wide = pen.measureText(text).width;
    if (wide > room) return this.plate(text, x, y, (size * room) / wide - 0.5, turned, middle);
    const [pw, ph] = [wide + size * 1.29, size * 1.71];
    const left = middle ? (w - pw) / 2 : x;
    if (turned <= 0.02) return y + ph;
    pen.save();
    pen.translate(0, y);
    pen.scale(1, turned);
    const plate = (grow, radius, color) => {
      pen.fillStyle = color;
      pen.beginPath();
      pen.roundRect(left - grow, -grow, pw + grow * 2, ph + grow * 2, radius);
      pen.fill();
    };
    plate(size * 0.05, size * 0.27, "#0c1d3f");
    plate(0, size * 0.225, "#f4f3ec");
    plate(-size * 0.097, size * 0.13, "#123a9a");
    pen.fillStyle = "#f4f3ec";
    pen.textBaseline = "alphabetic";
    pen.textAlign = "center";
    pen.fillText(text, left + pw / 2, ph / 2 + pen.measureText("H").actualBoundingBoxAscent / 2);
    pen.restore();
    return y + ph;
  }

  /** Lines of about the same length. */
  lines(text, most) {
    const { pen } = this;
    const fit = (wide) => {
      const out = [""];
      for (const word of text.split(" ")) {
        const next = `${out.at(-1)} ${word}`.trim();
        if (out.at(-1) && pen.measureText(next).width > wide) out.push(word);
        else out[out.length - 1] = next;
      }
      return out;
    };
    let best = fit(most);
    for (let wide = most * 0.96; wide > most * 0.4; wide *= 0.96) {
      const next = fit(wide);
      if (next.length > best.length) break;
      best = next;
    }
    return best;
  }

  draw(t) {
    const { pen, w, h, u, tall } = this;
    const turned = (from) => {
      const k = clamp((t - from) / 0.5, 0, 1);
      return Math.max(0, Math.cos((1 - k) ** 2 * 1.6 * Math.cos(k * 2.6)));
    };
    if (t < this.last) {
      if (this.sign) this.plate(this.sign, (tall ? 60 : 84) * u, (tall ? 232 : 76) * u, (tall ? 104 : 78) * u, turned(this.signAt));
      const k = clamp((t - this.lineAt) / 0.5, 0, 1);
      this.say(this.line, h - (tall ? 390 : 84) * u, (tall ? 52 : 44) * u, this.lineOn ? k : 1 - k);
      return;
    }
    // In a wide picture it stands on the left, where the sea is empty.
    const x = tall ? w / 2 : 84 * u;
    const below = this.plate("Down My Street", x, h * (tall ? 0.56 : 0.605), (tall ? 168 : 120) * u, turned(this.last), tall);
    const seen = clamp((t - this.last - 0.5) / 0.5, 0, 1);
    if (!seen) return;
    pen.save();
    pen.globalAlpha = seen;
    pen.textAlign = tall ? "center" : "left";
    pen.textBaseline = "alphabetic";
    pen.shadowColor = "#04141b";
    pen.shadowBlur = 26 * u;
    pen.fillStyle = "#fff";
    pen.font = plain((tall ? 56 : 44) * u, 600);
    pen.fillText("What is left of your street?", x, below + (tall ? 92 : 74) * u);
    pen.fillStyle = "#ffc46b";
    pen.font = street((tall ? 78 : 64) * u);
    pen.fillText(HOME, x, below + (tall ? 182 : 144) * u);
    // The map's makers ask to be named wherever a picture of it goes.
    pen.fillStyle = "#f1e6cf";
    pen.font = plain(24 * u, 400);
    pen.fillText("OpenFreeMap © OpenMapTiles Data from OpenStreetMap", x, h - (tall ? 220 : 26) * u);
    pen.restore();
  }

  say(text, bottom, size, seen) {
    if (!text || seen <= 0) return;
    const { pen, w } = this;
    pen.save();
    pen.globalAlpha = seen;
    pen.font = plain(size);
    if (this.split?.text !== text) this.split = { text, lines: this.lines(text, w * 0.82) };
    const { lines } = this.split;
    const wide = Math.max(...lines.map((one) => pen.measureText(one).width)) + size * 1.7;
    const high = lines.length * size * 1.38 + size * 0.72;
    pen.fillStyle = "#04141bcc";
    pen.beginPath();
    pen.roundRect((w - wide) / 2, bottom - high, wide, high, size * 0.33);
    pen.fill();
    pen.fillStyle = "#f1e6cf";
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    lines.forEach((one, i) => pen.fillText(one, w / 2, bottom - high + size * (0.36 + 1.02 + i * 1.38)));
    pen.restore();
  }
}

/** Waits until the encoder has room again, and lets the page breathe. */
const breath = (() => {
  const { port1, port2 } = new MessageChannel();
  const turn = () => new Promise((go) => {
    port1.onmessage = go;
    port2.postMessage(0);
  });
  return async (encoder) => {
    await turn();
    while (encoder.encodeQueueSize > 6) await Promise.race([new Promise((go) => encoder.addEventListener("dequeue", go, { once: true })), new Promise((go) => setTimeout(go, 30))]);
  };
})();

/** Up on the rafts somebody starts to play when the first ones float into the picture, and with the years there are more. */
const players = ({ film }) => (film ? [1.8, 3, 4].filter((after) => film.t > film.open + after).length : 4);

/** The evening runs once without pictures, to know what is heard when. The browser then calculates the sound while the pictures are drawn. */
function listen(game, size) {
  const back = game.shoot(size, () => {});
  try {
    const total = lengthOf(game);
    const offline = new OfflineAudioContext(2, Math.ceil((total / FPS) * RATE), RATE);
    const sound = new Sound();
    sound.clock = 0;
    sound.start(offline);
    sound.update = (state) => Sound.prototype.update.call(sound, { ...state, layers: players(game) });
    game.sound = sound;
    for (let i = 0; i < total; i++) {
      sound.clock = i / FPS;
      game.step(i ? 1 / FPS : 0);
    }
    sound.master.gain.setTargetAtTime(0, total / FPS - 0.8, 0.22);
    return offline.startRendering();
  } finally {
    back();
  }
}
const lengthOf = (game) => Math.ceil((game.film.end + LAST) * FPS);

/** The film with nobody watching: picture after picture, as fast as they are drawn. */
async function develop(game, { stage, words, how, total, onPart, signal }) {
  const { width, height } = stage;
  game.sound = new Sound();
  let failed = null;
  const made = { pictures: [], sound: [] };
  const about = {};
  const keep = (list, kind) => (chunk, more) => {
    if (more?.decoderConfig) about[kind] ??= more.decoderConfig;
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    list.push({ data, at: chunk.timestamp, long: chunk.duration, key: chunk.type === "key" });
  };
  const error = (problem) => (failed ??= problem);
  const video = new VideoEncoder({ output: keep(made.pictures, "video"), error });
  const audio = new AudioEncoder({ output: keep(made.sound, "audio"), error });
  try {
    video.configure(how.video);
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted();
      if (failed) throw failed;
      game.step(i ? 1 / FPS : 0);
      game.draw(1 / FPS);
      words.pen.drawImage(game.canvas, 0, 0);
      words.draw(i / FPS);
      const picture = new VideoFrame(stage, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS), alpha: "discard" });
      video.encode(picture, { keyFrame: i % (FPS * 2) === 0 });
      picture.close();
      onPart((i / total) * 0.98, Math.round(total / FPS), false);
      await breath(video);
    }
    await video.flush();
    const heard = await how.heard;
    signal.throwIfAborted();
    audio.configure(how.audio);
    const step = 4800;
    for (let from = 0; from < heard.length; from += step) {
      const n = Math.min(step, heard.length - from);
      const data = new Float32Array(n * 2);
      for (let c = 0; c < 2; c++) data.set(heard.getChannelData(c).subarray(from, from + n), c * n);
      const piece = new AudioData({ format: "f32-planar", sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((from * 1e6) / RATE), data });
      audio.encode(piece);
      piece.close();
      if (failed) throw failed;
    }
    await audio.flush();
    if (failed) throw failed;
    onPart(1, Math.round(total / FPS), false);
    return mp4([pictures(made.pictures, FPS, about.video, width, height), track(made.sound, RATE, about.audio)]);
  } finally {
    for (const encoder of [video, audio]) if (encoder.state !== "closed") encoder.close();
  }
}

/** The film at normal speed, for browsers that can only record what they see. */
async function record(game, { stage, words, total, onPart, signal }) {
  const type = LIVE.find((one) => MediaRecorder.isTypeSupported(one));
  if (!type) throw new Error("no format");
  const { ctx, last } = game.sound;
  const show = (t, dt) => {
    game.step(dt);
    game.draw(dt);
    words.pen.drawImage(game.canvas, 0, 0);
    words.draw(t);
  };
  // The first picture is there before the recorder looks.
  show(0, 0);
  const stream = stage.captureStream(FPS);
  const ear = ctx.createMediaStreamDestination();
  last.connect(ear);
  stream.addTrack(ear.stream.getAudioTracks()[0]);
  const update = game.sound.update;
  game.sound.update = (state) => update.call(game.sound, { ...state, layers: players(game) });
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.round((stage.width * stage.height * FPS) / 9.5), audioBitsPerSecond: 160000 });
  const parts = [];
  recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
  const done = new Promise((good, bad) => {
    recorder.onstop = good;
    recorder.onerror = (event) => bad(event.error ?? new Error("recorder"));
  });
  // While the page is hidden nothing is drawn, so nothing is filmed either.
  const hide = () => (document.hidden ? recorder.state === "recording" && recorder.pause() : recorder.state === "paused" && recorder.resume());
  document.addEventListener("visibilitychange", hide);
  try {
    let t = 0;
    let before = performance.now();
    recorder.start(1000);
    while (t < total / FPS) {
      signal.throwIfAborted();
      const now = await new Promise((go) => requestAnimationFrame(go));
      const dt = clamp((now - before) / 1000, 0, 0.06);
      before = now;
      t += dt;
      show(t, dt);
      onPart(Math.min(1, (t * FPS) / total), Math.round(total / FPS), true);
      if (recorder.state === "inactive") break;
    }
    if (recorder.state !== "inactive") recorder.stop();
    await done;
    return new Blob(parts, { type: type.split(";")[0] });
  } finally {
    document.removeEventListener("visibilitychange", hide);
    if (recorder.state !== "inactive") recorder.stop();
    last.disconnect(ear);
    for (const one of stream.getTracks()) one.stop();
    delete game.sound.update;
  }
}

/** Films the evening the sea came on the given canvas. Returns the finished file and how long it is. */
export async function makeVideo(game, { stage, tall, onPart = () => {}, signal }) {
  const size = game.touch ? [720, 1280] : [1080, 1920];
  if (!tall) size.reverse();
  [stage.width, stage.height] = size;
  const pen = stage.getContext("2d", { alpha: false });
  await Promise.all([document.fonts.load(street(40), game.name), document.fonts.load(plain(40, 600)), document.fonts.load(plain(40, 400))]).catch(() => {});
  const awake = await navigator.wakeLock?.request("screen").catch(() => null);
  const take = async (way, how) => {
    const words = new Words(pen, ...size);
    const back = game.shoot(size, (news) => words.set(game.film.t, news));
    try {
      const total = lengthOf(game);
      words.last = game.film.end + 0.15;
      words.set(-9, { sign: game.name, line: "The evening the sea came." });
      const blob = await way(game, { stage, words, how, total, onPart, signal });
      return { blob, seconds: Math.round(total / FPS), ending: blob.type.includes("webm") ? "webm" : "mp4" };
    } finally {
      back();
    }
  };
  try {
    const how = await formats(size);
    if (how) {
      try {
        const heard = listen(game, size);
        heard.catch(() => {});
        return await take(develop, { ...how, heard });
      } catch (error) {
        if (signal.aborted) throw error;
        console.warn("The video could not be written picture by picture.", error);
      }
    }
    return await take(record);
  } finally {
    awake?.release().catch(() => {});
  }
}
