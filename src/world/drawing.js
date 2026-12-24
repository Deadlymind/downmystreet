// What a child of the house has drawn with wax crayons: your house, with the sea over it.
// The walls, the floors, the windows and the roof are those of the real one.
import { dice } from "../map/shape.js";
import { FAMILY } from "./pictures.js";

export const PAPER = [1414, 1000];
const TAU = Math.PI * 2;
const fract = (v) => v - Math.floor(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The colour of the real wall, as bright as a crayon can make it. The numbers are those of the shader that paints the house. */
function crayonOf(rgb) {
  const list = rgb.map((v) => v ** (1 / 2.2));
  const mid = (list[0] + list[1] + list[2]) / 3;
  return `rgb(${list.map((v) => Math.round(255 * clamp(mid + (v - mid) * 1.7 + 0.05, 0, 0.96))).join(" ")})`;
}
function wallOf(s) {
  const k = Math.floor(fract(s * 17.3) * 9);
  if (k < 1) return [0.7, 0.65, 0.53];
  if (k < 2) return [0.7, 0.49, 0.24];
  if (k < 4) return fract(s * 5.1) < 0.6 ? [0.48, 0.19, 0.12] : [0.54, 0.38, 0.24];
  if (k < 5) return [0.46, 0.46, 0.43];
  if (k < 6) return [0.67, 0.37, 0.31];
  if (k < 7) return [0.36, 0.49, 0.55];
  if (k < 8) return [0.44, 0.53, 0.38];
  return [0.56, 0.43, 0.3];
}

/** A box of crayons for a sheet of wax that lies over the paper. */
class Crayons {
  constructor(canvas, roll) {
    this.pen = canvas.getContext("2d", { willReadFrequently: true });
    this.roll = roll;
    this.pen.lineCap = this.pen.lineJoin = "round";
  }
  shake(size) {
    return (this.roll() - 0.5) * size;
  }
  /** One stroke: three thin ones that never quite meet. */
  line(points, colour, wide = 9, closed = false) {
    const { pen } = this;
    pen.strokeStyle = colour;
    for (let k = 0; k < 3; k++) {
      pen.globalAlpha = 0.62;
      pen.lineWidth = wide * (0.5 + this.roll() * 0.35);
      pen.beginPath();
      const at = points.map(([x, y]) => [x + this.shake(wide * 0.55), y + this.shake(wide * 0.55)]);
      if (closed) at.push(at[0]);
      pen.moveTo(...at[0]);
      for (let i = 1; i < at.length; i++) {
        const [[ax, ay], [bx, by]] = [at[i - 1], at[i]];
        const far = Math.hypot(bx - ax, by - ay);
        pen.quadraticCurveTo((ax + bx) / 2 + this.shake(far * 0.035), (ay + by) / 2 + this.shake(far * 0.035), bx, by);
      }
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }
  round(x, y, r, colour, wide = 8, s = r) {
    this.line(Array.from({ length: 13 }, (_, i) => [x + Math.cos((i / 12) * TAU) * r, y + Math.sin((i / 12) * TAU) * s]), colour, wide);
  }
  /** Fills a shape the way a child does: to and fro, never quite to the edge, sometimes over it. */
  fill(points, colour, { wide = 13, lean = 0.5, gap = 0.72, over = 3 } = {}) {
    const { pen } = this;
    const [c, s] = [Math.cos(lean), Math.sin(lean)];
    const turned = points.map(([x, y]) => [x * c + y * s, y * c - x * s]);
    const [low, high] = [Math.min(...turned.map((p) => p[1])), Math.max(...turned.map((p) => p[1]))];
    pen.strokeStyle = colour;
    pen.globalAlpha = 0.8;
    pen.lineWidth = wide;
    pen.beginPath();
    let first = true;
    let way = 1;
    for (let y = low + wide * 0.4; y < high; y += wide * gap) {
      const cuts = [];
      turned.forEach(([ax, ay], i) => {
        const [bx, by] = turned[(i + 1) % turned.length];
        if (ay > y !== by > y) cuts.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      });
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const [from, to] = [cuts[i] + wide * 0.35 - over + this.shake(wide * 0.7), cuts[i + 1] - wide * 0.35 + over + this.shake(wide * 0.7)];
        if (to <= from) continue;
        const [a, b] = way > 0 ? [from, to] : [to, from];
        const [y0, y1] = [y + this.shake(wide * 0.3), y + wide * gap * 0.5 + this.shake(wide * 0.3)];
        const put = (x, v) => [x * c - v * s, x * s + v * c];
        if (first || cuts.length > 2) pen.moveTo(...put(a, y0));
        else pen.lineTo(...put(a, y0));
        pen.lineTo(...put(b, y1));
        first = false;
        way = -way;
      }
    }
    pen.stroke();
    pen.globalAlpha = 1;
  }
  shape(points, colour, edge, { line = 9, ...more } = {}) {
    this.fill(points, colour, more);
    this.line(points, edge ?? colour, line, true);
  }
  dot(x, y, r, colour) {
    const { pen } = this;
    pen.fillStyle = colour;
    pen.beginPath();
    pen.ellipse(x, y, r, r * (0.9 + this.roll() * 0.2), 0, 0, TAU);
    pen.fill();
  }
}

const boxOf = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const ringOf = (x, y, r, s = r, n = 14) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * s]);

/** `home` is the real house and `front` the wall with its door. `make` gives a second canvas for the wax. */
export function paintDrawing(canvas, { home, front }, make = () => document.createElement("canvas")) {
  const [W, H] = PAPER;
  canvas.width = W;
  canvas.height = H;
  const roll = dice(Math.floor(front.s * 9973) + 11);
  const wax = make();
  wax.width = W;
  wax.height = H;
  const c = new Crayons(wax, roll);
  const [ink, sun, sea, deep, sand] = ["#2b211c", "#f5b81f", "#3f8fd0", "#2a63a8", "#dba852"];

  // The sun, and the sea right across the sheet.
  c.shape(ringOf(1216, 92, 56), sun, "#ee9a1a", { wide: 15, lean: 0.9 });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + 0.2;
    c.line([[1216 + Math.cos(a) * 76, 92 + Math.sin(a) * 76], [1216 + Math.cos(a) * (108 + (i % 2) * 22), 92 + Math.sin(a) * (108 + (i % 2) * 22)]], "#f0a51c", 11);
  }
  const top = 238;
  for (let row = 0; row < 26; row++) {
    const y = top + 30 + row * 26;
    let x = 14 + roll() * 60;
    while (x < W - 40) {
      const long = 90 + roll() * 260;
      const to = Math.min(W - 16, x + long);
      c.pen.globalAlpha = 1;
      c.line([[x, y + c.shake(9)], [(x + to) / 2, y + c.shake(16)], [to, y + c.shake(9)]], row % 3 === 1 ? "#8cc3e6" : row % 3 ? "#a5d2ec" : "#79b4de", 10);
      x = to + 16 + roll() * 46;
    }
  }
  const wave = (y, colour, wide, step = 74, high = 26) => {
    const list = [];
    for (let x = -20; x < W + step; x += step / 2) list.push([x, y + (Math.round((x + 20) / (step / 2)) % 2 ? -high : high * 0.4) + c.shake(6)]);
    c.line(list, colour, wide);
  };
  wave(top, sea, 17);
  wave(top + 26, deep, 12);

  // Up there people live on rafts. One of them waves.
  const raft = (x, y, k, colour) => {
    c.shape(boxOf(x - 74 * k, y, 148 * k, 17 * k), "#8a5a30", ink, { wide: 10, lean: 0.05, line: 6 });
    c.shape(boxOf(x - 50 * k, y - 62 * k, 74 * k, 62 * k), colour, ink, { wide: 11, line: 6 });
    c.shape([[x - 62 * k, y - 60 * k], [x - 13 * k, y - 106 * k], [x + 36 * k, y - 60 * k]], "#7a3b26", ink, { wide: 11, lean: -0.6, line: 6 });
    c.shape(boxOf(x - 32 * k, y - 46 * k, 24 * k, 24 * k), "#ffd23f", ink, { wide: 9, line: 5 });
  };
  raft(330, top - 26, 1.08, "#c8452f");
  raft(560, top - 14, 0.8, "#3d7a5a");
  const [px, py] = [406, top - 30];
  c.round(px, py - 72, 14, ink, 6);
  c.line([[px, py - 57], [px, py - 23]], ink, 7);
  c.line([[px - 12, py - 1], [px, py - 23], [px + 12, py - 1]], ink, 7);
  c.line([[px - 17, py - 34], [px, py - 48], [px + 24, py - 84]], ink, 7);

  // The bottom of the sea.
  const ground = 874;
  c.fill([[-10, ground], [280, ground - 14], [700, ground + 4], [1140, ground - 12], [W + 10, ground + 2], [W + 10, H + 20], [-10, H + 20]], sand, { wide: 17, lean: 0.06, gap: 0.66 });
  c.line([[-10, ground], [280, ground - 14], [700, ground + 4], [1140, ground - 12], [W + 10, ground + 2]], "#b98334", 11);
  for (let i = 0; i < 26; i++) c.dot(roll() * W, ground + 24 + roll() * 90, 3 + roll() * 3, "#a87a32");

  // The house. Children leave out a window or a floor when there are too many to draw.
  const floors = clamp(Math.floor((home.eaves + 0.35) / home.floor), 1, 4);
  const columns = clamp(front.count, 1, 5);
  const door = front.count <= 5 ? columns - 1 - front.at : 2;
  const high = floors < 2 ? 220 : Math.min(480, 132 * floors + 34);
  const wide = clamp(columns * 122 + 30, 236, 610);
  const [x0, y0] = [842 - wide / 2, ground - high + 4];
  // White walls get the crayon that comes closest to white.
  const wall = Math.floor(fract(front.s * 17.3) * 9) < 1 ? "#ecd8a4" : crayonOf(wallOf(front.s));
  // Smoke does not rise in the sea. Bubbles do.
  const chimney = (x, y, tall) => {
    c.shape(boxOf(x, y - tall, 42, tall), "#a4442c", ink, { wide: 12 });
    for (let i = 0; y - tall - 24 - i * 31 > top + 46 && i < 7; i++) c.round(x + 22 + Math.sin(i * 1.7) * 18, y - tall - 24 - i * 31, 7 + (i % 3) * 5, "#2a63a8", 5);
  };
  if (home.roof === "flat" || !home.roof) {
    chimney(x0 + wide * 0.72, y0 - 20, 66);
    c.shape(boxOf(x0 - 14, y0 - 26, wide + 28, 30), "#8d5a3a", ink, { wide: 12, lean: 0.05 });
  } else {
    const up = clamp(wide * 0.36, 96, 172);
    const tip = home.roof === "hip" ? wide * 0.2 : 10;
    chimney(x0 + wide * 0.76, y0 - up * 0.2, up * 0.72);
    c.shape([[x0 - 30, y0 + 4], [x0 + wide / 2 - tip, y0 - up], [x0 + wide / 2 + tip, y0 - up], [x0 + wide + 30, y0 + 4]], "#b8452c", ink, { wide: 15, lean: -0.5 });
  }
  c.shape(boxOf(x0, y0, wide, high), wall, ink, { wide: 15, lean: 0.62, line: 11 });

  // Somebody has come to see them, and the lamp of the small boat shines on the wall and on the front door.
  const cell = wide / columns;
  const tall = high / floors;
  const dx = x0 + (door + 0.5) * cell;
  const [dw, dh] = [Math.min(84, cell * 0.72), Math.min(tall * 0.84, 142)];
  const [bx, by] = [clamp(dx - dw / 2 - 300, 212, x0 - 122), ground - 126];
  const lit = [[bx + 104, by + 34], [dx - dw / 2 + 4, ground - dh - 6], [dx - dw / 2 + 4, ground - 4]];
  c.fill(lit, "#ffe04d", { wide: 13, lean: 0.12, gap: 0.86 });
  c.line([lit[0], lit[1]], "#f2b81e", 6);
  c.line([lit[0], lit[2]], "#f2b81e", 6);

  // Windows with a light in each, and everybody is at home.
  const holes = [];
  for (let j = 0; j < floors; j++) for (let i = 0; i < columns; i++) if (j || i !== door) holes.push([x0 + (i + 0.5) * cell, ground - (j + 0.5) * tall - 2, j]);
  const [ww, wh] = [Math.min(82, cell * 0.68), Math.min(92, tall * 0.62)];
  // The best places are in the middle, not too far up.
  const seats = [...holes].sort((a, b) => Math.abs(a[2] - 1) * 60 + Math.abs(a[0] - 842) * 0.4 - Math.abs(b[2] - 1) * 60 - Math.abs(b[0] - 842) * 0.4).slice(0, 4);
  const head = (x, y, { body, hair }, r, bow) => {
    c.shape([[x - r * 1.3, y + r * 2.5], [x - r * 0.8, y + r * 1.05], [x + r * 0.8, y + r * 1.05], [x + r * 1.3, y + r * 2.5]], body, body, { wide: 7, line: 5, over: 0 });
    c.dot(x, y - r * 0.18, r * 1.16, hair);
    c.dot(x, y + r * 0.1, r * 0.86, "#f0c3a0");
    for (const s of [-1, 1]) c.dot(x + s * r * 0.34, y, r * 0.13, ink);
    c.line([[x - r * 0.36, y + r * 0.38], [x, y + r * 0.58], [x + r * 0.36, y + r * 0.38]], "#b8322a", 4);
    if (bow) for (const s of [-1, 1]) c.dot(x + s * r * 0.9, y - r * 1.0, r * 0.34, "#d8382c");
  };
  for (const [x, y] of holes) {
    c.pen.clearRect(x - ww / 2, y - wh / 2, ww, wh);
    c.shape(boxOf(x - ww / 2, y - wh / 2, ww, wh), "#ffd84a", ink, { wide: 12, lean: 1.1, gap: 0.6, line: 8 });
  }
  // Two share a window if there are not enough of them.
  const share = seats.length > 3 ? 1 : 2;
  const size = Math.min(ww * 0.26, wh * 0.24, 21) * (share > 1 ? 0.82 : 1);
  [3, 1, 0, 2].slice(0, seats.length * share).forEach((who, i) => {
    const [x, y] = seats[Math.floor(i / share)];
    head(x + (share > 1 ? ((i % 2) - 0.5) * ww * 0.46 : 0), y - wh * 0.06, FAMILY[who], size, who === 3);
  });
  // The front door, with a round handle and a step.
  c.pen.clearRect(dx - dw / 2, ground - dh, dw, dh);
  c.shape(boxOf(dx - dw / 2, ground - dh, dw, dh + 2), "#2c5fc0", ink, { wide: 13, lean: 1.45, gap: 0.58, line: 10 });
  c.dot(dx - dw * 0.3, ground - dh * 0.46, 7, "#ffcf3a");
  c.shape(boxOf(dx - dw * 0.72, ground, dw * 1.44, 16), "#9a8f7c", ink, { wide: 9, lean: 0.05, line: 6 });

  // The boat itself, with somebody looking out of it.
  const hull = ringOf(bx, by, 96, 60, 18);
  c.pen.save();
  c.pen.globalCompositeOperation = "destination-out";
  c.pen.beginPath();
  hull.forEach(([x, y], i) => (i ? c.pen.lineTo(x, y) : c.pen.moveTo(x, y)));
  c.pen.fill();
  c.pen.restore();
  for (const s of [-1, 1]) c.shape([[bx - 86, by + s * 8], [bx - 132, by + s * 46], [bx - 112, by + s * 4]], "#fbf0d0", "#2450a8", { wide: 9, line: 7 });
  c.shape(boxOf(bx - 28, by - 88, 54, 34), "#fbf0d0", "#2450a8", { wide: 10, line: 8 });
  c.shape(hull, "#f7e8bd", "#2450a8", { wide: 13, lean: 0.2, gap: 0.64, line: 12 });
  c.shape(ringOf(bx + 48, by - 4, 34), "#ffd84a", "#b9812a", { wide: 9, line: 9 });
  c.dot(bx + 48, by - 6, 15, "#8a5a34");
  c.dot(bx + 48, by - 2, 12, "#f0c3a0");
  c.line([[bx + 42, by + 3], [bx + 48, by + 7], [bx + 54, by + 3]], "#b8322a", 3.5);
  c.round(bx - 22, by - 4, 15, "#b9812a", 7);
  c.round(bx - 66, by - 2, 12, "#b9812a", 7);
  c.shape([[bx + 84, by + 26], [bx + 112, by + 18], [bx + 112, by + 52], [bx + 84, by + 42]], "#2f7a5a", ink, { wide: 8, line: 6 });
  c.round(bx - 142, by, 9, ink, 6, 32);
  for (let i = 0; i < 4; i++) c.round(bx - 168 - i * 25, by - 12 - i * i * 7, 6 + (i % 2) * 5, "#2a63a8", 5);

  // Everybody else who lives down there.
  const fish = (x, y, k, colour, way = 1) => {
    c.shape(ringOf(x, y, 40 * k, 22 * k), colour, ink, { wide: 9, line: 6 });
    c.shape([[x - way * 36 * k, y], [x - way * 68 * k, y - 22 * k], [x - way * 66 * k, y + 22 * k]], colour, ink, { wide: 8, line: 6 });
    c.dot(x + way * 20 * k, y - 5 * k, 4.5 * k + 1, ink);
    c.line([[x + way * 34 * k, y + 5 * k], [x + way * 26 * k, y + 10 * k], [x + way * 19 * k, y + 9 * k]], ink, 4);
  };
  fish(1262, 432, 1.05, "#f2802a", -1);
  fish(1192, 560, 0.7, "#e0483a", -1);
  fish(1318, 620, 0.8, "#f5b81f", -1);
  fish(506, 372, 0.72, "#f2802a");
  // The whale and her calf.
  for (const [x, y, k] of [[196, 420, 1], [330, 512, 0.44]]) {
    c.shape([[x - 118 * k, y + 14 * k], [x - 92 * k, y - 34 * k], [x - 20 * k, y - 56 * k], [x + 62 * k, y - 34 * k], [x + 104 * k, y + 2 * k], [x + 58 * k, y + 34 * k], [x - 40 * k, y + 46 * k]], "#4d6f9e", "#22406e", { wide: 6 + 8 * k, lean: 0.25, line: 5 + 4 * k });
    c.shape([[x + 98 * k, y + 2 * k], [x + 146 * k, y - 44 * k], [x + 138 * k, y - 4 * k], [x + 156 * k, y + 30 * k]], "#4d6f9e", "#22406e", { wide: 6 + 6 * k, line: 5 + 3 * k });
    c.dot(x - 78 * k, y - 8 * k, 6 * k + 1.5, ink);
    c.line([[x - 114 * k, y + 16 * k], [x - 80 * k, y + 22 * k], [x - 56 * k, y + 10 * k]], "#22406e", 4 + 3 * k);
  }
  for (const [x, h, colour] of [[52, 170, "#3f8a45"], [96, 116, "#5aa04a"], [1204, 150, "#3f8a45"], [1356, 210, "#5aa04a"], [1312, 120, "#3f8a45"]]) c.line(Array.from({ length: 6 }, (_, i) => [x + (i % 2 ? 15 : -11), ground + 8 - (i * h) / 5]), colour, 13);
  const star = (x, y, r, colour) => c.shape(Array.from({ length: 10 }, (_, i) => [x + Math.sin(i * 0.6283) * (i % 2 ? r * 0.45 : r), y - Math.cos(i * 0.6283) * (i % 2 ? r * 0.45 : r)]), colour, ink, { wide: 8, line: 5 });
  star(1256, 932, 30, "#e0603a");
  star(150, 946, 24, "#d9468a");
  // How old she was. Nobody needs another language for that.
  c.line([[1330, 906], [1364, 903], [1342, 962]], "#c8452f", 10);
  c.line([[1334, 936], [1362, 932]], "#c8452f", 7);

  // The wax sticks only to the tips of the paper.
  const sheet = c.pen.getImageData(0, 0, W, H);
  const { data } = sheet;
  const cellSize = 3;
  const across = Math.ceil(W / cellSize) + 2;
  const rough = Float32Array.from({ length: across * (Math.ceil(H / cellSize) + 2) }, () => roll());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = (y * W + x) * 4 + 3;
    if (!data[at]) continue;
    const [u, v] = [x / cellSize, y / cellSize];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [f, g] = [u - i, v - j];
    const k = j * across + i;
    const grain = (rough[k] * (1 - f) + rough[k + 1] * f) * (1 - g) + (rough[k + across] * (1 - f) + rough[k + across + 1] * f) * g;
    data[at] *= clamp(1.75 - grain * 2.1 + (data[at] / 255 - 0.85) * 1.2, 0.12, 1);
  }
  c.pen.putImageData(sheet, 0, 0);

  const pen = canvas.getContext("2d");
  pen.fillStyle = "#efe6d0";
  pen.fillRect(0, 0, W, H);
  // It lay folded in the box for a long time.
  for (let i = 0; i < 60; i++) {
    pen.globalAlpha = 0.05;
    pen.fillStyle = i % 3 ? "#b99b62" : "#fff8e6";
    pen.beginPath();
    pen.ellipse(roll() * W, roll() * H, 20 + roll() * 150, 14 + roll() * 90, roll() * 3, 0, TAU);
    pen.fill();
  }
  pen.globalAlpha = 1;
  pen.drawImage(wax, 0, 0);
  for (const [a, b, c1, d] of [[W / 2 + 4, 0, W / 2 - 3, H], [0, H / 2 - 5, W, H / 2 + 6]]) {
    for (const [shift, colour, alpha] of [[0, "#7a5f34", 0.3], [2.5, "#fffaf0", 0.75]]) {
      pen.globalAlpha = alpha;
      pen.strokeStyle = colour;
      pen.lineWidth = 2;
      pen.beginPath();
      pen.moveTo(a + shift, b + shift);
      pen.lineTo(c1 + shift, d + shift);
      pen.stroke();
    }
  }
  pen.globalAlpha = 1;
  return canvas;
}
