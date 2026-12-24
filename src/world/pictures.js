// Everything flat in your house: carpets, pictures in frames, clock faces and what a child has pinned to the wall.
// All of it is painted on one sheet when the house is built.
import { dice } from "../map/shape.js";

export const SHEET = [1536, 1024];
/** Where each picture lies on the sheet: left, top, width, height. */
export const PIECES = {
  rug: [0, 0, 384, 512], runner: [384, 0, 128, 512], kidrug: [512, 0, 384, 384], portrait: [896, 0, 384, 272], clock: [1280, 0, 256, 256], notes: [896, 280, 192, 132], marks: [1472, 264, 64, 560],
  frame1: [0, 520, 144, 176], frame2: [152, 520, 144, 176], frame3: [304, 520, 144, 176], frame4: [456, 520, 144, 176], frame5: [608, 520, 144, 176], frame6: [760, 520, 144, 176], frame7: [912, 520, 144, 176],
  paper1: [0, 704, 160, 128], paper2: [168, 704, 160, 128], paper3: [336, 704, 160, 128], paper4: [504, 704, 160, 128], mirror: [672, 704, 160, 256], news: [840, 704, 160, 128],
};

/** The people of the house, in the colours they wear: in the picture over the sofa and in every drawing of the child. */
export const FAMILY = [
  { tall: 1, body: "#2f5d8c", hair: "#3a2416", skirt: false },
  { tall: 0.94, body: "#c2452f", hair: "#7a3f1c", skirt: true },
  { tall: 0.8, body: "#6d6a86", hair: "#d8d3c6", skirt: true },
  { tall: 0.62, body: "#e5a92f", hair: "#7a3f1c", skirt: true },
];

function onto(ctx, name, draw) {
  const [x, y, w, h] = PIECES[name];
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x, y);
  draw(ctx, w, h);
  ctx.restore();
}
const fill = (ctx, colour, x, y, w, h) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
};
const shape = (ctx, colour, points) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.fill();
};
const dot = (ctx, colour, x, y, r, s = r) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, r, s, 0, 0, 7);
  ctx.fill();
};

/** One of the family, standing, with the feet at (x, y). */
export function person(ctx, { body, hair, skirt, tall }, x, y, size, line) {
  const h = size * tall;
  const w = h * 0.17;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.75, y - h * 0.76);
  ctx.quadraticCurveTo(x, y - h * 0.86, x + w * 0.75, y - h * 0.76);
  if (skirt) ctx.lineTo(x + w * 1.5, y - h * 0.24), ctx.lineTo(x - w * 1.5, y - h * 0.24);
  else ctx.lineTo(x + w * 0.85, y - h * 0.4), ctx.lineTo(x - w * 0.85, y - h * 0.4);
  ctx.fill();
  ctx.lineWidth = w * 0.55;
  ctx.lineCap = "round";
  ctx.strokeStyle = skirt ? "#e0ae88" : "#33302e";
  ctx.beginPath();
  for (const s of [-0.42, 0.42]) ctx.moveTo(x + w * s, y - h * (skirt ? 0.24 : 0.42)), ctx.lineTo(x + w * s, y);
  ctx.stroke();
  ctx.lineWidth = w * 0.42;
  ctx.strokeStyle = body;
  ctx.beginPath();
  for (const s of [-1, 1]) ctx.moveTo(x + w * 0.7 * s, y - h * 0.74), ctx.lineTo(x + w * 1.35 * s, y - h * 0.46);
  ctx.stroke();
  dot(ctx, hair, x, y - h * 0.915, h * 0.1, h * 0.105);
  dot(ctx, "#e8b891", x, y - h * 0.895, h * 0.078, h * 0.086);
  if (line) for (const s of [-1, 1]) dot(ctx, line, x + h * 0.03 * s, y - h * 0.9, h * 0.011);
}

export function paintSheet(canvas) {
  [canvas.width, canvas.height] = SHEET;
  const ctx = canvas.getContext("2d");
  const seed = dice(0.417);
  fill(ctx, "#8a7a5c", 0, 0, ...SHEET);

  // The big carpet: borders in borders, and a medallion.
  onto(ctx, "rug", (c, w, h) => {
    fill(c, "#7d2418", 0, 0, w, h);
    fill(c, "#d9b566", 14, 14, w - 28, h - 28);
    fill(c, "#1f3f4a", 20, 20, w - 40, h - 40);
    for (let i = 0; i < 2; i++)
      for (let y = 34; y < h - 24; y += 25.4) for (const x of [38, w - 38]) shape(c, i ? "#d9b566" : "#b8432c", i ? [[x, y - 5], [x + 5, y], [x, y + 5], [x - 5, y]] : [[x, y - 11], [x + 11, y], [x, y + 11], [x - 11, y]]);
    for (let i = 0; i < 2; i++)
      for (let x = 62; x < w - 40; x += 26) for (const y of [38, h - 38]) shape(c, i ? "#d9b566" : "#b8432c", i ? [[x, y - 5], [x + 5, y], [x, y + 5], [x - 5, y]] : [[x, y - 11], [x + 11, y], [x, y + 11], [x - 11, y]]);
    fill(c, "#d9b566", 56, 56, w - 112, h - 112);
    fill(c, "#97301f", 61, 61, w - 122, h - 122);
    for (let i = 0; i < 150; i++) {
      const [x, y] = [72 + seed() * (w / 2 - 80), 72 + seed() * (h / 2 - 80)];
      const colour = ["#d9b566", "#1f3f4a", "#e4d3ab", "#b8432c"][i % 4];
      for (const [a, b] of [[x, y], [w - x, y], [x, h - y], [w - x, h - y]]) dot(c, colour, a, b, 2 + (i % 3), 2 + (i % 3));
    }
    [[108, "#d9b566"], [100, "#1f3f4a"], [78, "#b8432c"], [70, "#e4d3ab"], [46, "#97301f"], [30, "#d9b566"], [18, "#1f3f4a"]].forEach(([r, colour]) => shape(c, colour, Array.from({ length: 32 }, (_, k) => [w / 2 + Math.sin((k / 32) * 6.283) * r * (k % 2 ? 0.86 : 1), h / 2 + Math.cos((k / 32) * 6.283) * r * 1.38 * (k % 2 ? 0.86 : 1)])));
  });
  onto(ctx, "runner", (c, w, h) => {
    fill(c, "#26403a", 0, 0, w, h);
    fill(c, "#d2ac5a", 9, 0, 4, h);
    fill(c, "#d2ac5a", w - 13, 0, 4, h);
    for (let y = 0; y < h; y += 64) {
      shape(c, "#a8402c", [[w / 2, y + 4], [w - 24, y + 32], [w / 2, y + 60], [24, y + 32]]);
      shape(c, "#e2c88c", [[w / 2, y + 16], [w - 40, y + 32], [w / 2, y + 48], [40, y + 32]]);
      shape(c, "#26403a", [[w / 2, y + 23], [w - 50, y + 32], [w / 2, y + 41], [50, y + 32]]);
    }
  });
  // The round carpet of the child: the sun, with rays.
  onto(ctx, "kidrug", (c, w) => {
    const m = w / 2;
    dot(c, "#e9e0c6", m, m, m);
    dot(c, "#2e6a8e", m, m, m - 12);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.283;
      const at = (r, b) => [m + Math.sin(a + b) * r, m + Math.cos(a + b) * r];
      shape(c, k % 2 ? "#e9a63a" : "#e4d9b4", [at(92, -0.17), at(k % 2 ? 160 : 138, 0), at(92, 0.17)]);
    }
    dot(c, "#e9a63a", m, m, 92);
    dot(c, "#d2552f", m, m, 74);
    dot(c, "#f0c45c", m, m, 66);
    for (const s of [-1, 1]) dot(c, "#3a2416", m + 24 * s, m - 12, 6, 8);
    c.strokeStyle = "#3a2416";
    c.lineWidth = 6;
    c.lineCap = "round";
    c.beginPath();
    c.arc(m, m + 2, 32, 0.45, 2.7);
    c.stroke();
  });
  // The family, all four of them, and the dog.
  onto(ctx, "portrait", (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#c98a4b");
    sky.addColorStop(0.7, "#e3c58c");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    fill(c, "#5d7650", 0, h * 0.78, w, h);
    for (let i = 0; i < 90; i++) dot(c, ["#4b6442", "#728b58", "#c79a55"][i % 3], seed() * w, h * (0.8 + seed() * 0.2), 9, 3);
    dot(c, "#3e5b3f", 46, 104, 62, 74);
    dot(c, "#50704a", 26, 92, 44, 54);
    fill(c, "#4b3220", 42, 150, 12, 80);
    [[138, 0], [206, 1], [308, 2], [257, 3]].forEach(([x, i]) => person(c, FAMILY[i], x, h - 22, 208, "#2a1c14"));
    // Brown, with one white ear.
    dot(c, "#7d4c29", 92, h - 46, 25, 13);
    for (const x of [74, 82, 102, 110]) fill(c, "#7d4c29", x - 3, h - 42, 6, 24);
    dot(c, "#7d4c29", 116, h - 62, 12, 10);
    dot(c, "#efe6d2", 110, h - 70, 4, 9);
    dot(c, "#2a1c14", 126, h - 62, 3);
  });
  onto(ctx, "clock", (c, w) => {
    const m = w / 2;
    fill(c, "#7a4a22", 0, 0, w, w);
    dot(c, "#efe4c6", m, m, m - 2);
    c.lineCap = "butt";
    c.strokeStyle = "#241a14";
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * 6.283;
      c.lineWidth = k % 5 ? 2 : 8;
      c.beginPath();
      c.moveTo(m + Math.sin(a) * (k % 5 ? 112 : 96), m - Math.cos(a) * (k % 5 ? 112 : 96));
      c.lineTo(m + Math.sin(a) * 118, m - Math.cos(a) * 118);
      c.stroke();
    }
    // Four minutes past six: then the water was up to the clocks.
    for (const [a, long, wide] of [[Math.PI * (1 + 4 / 360), 62, 11], [(4 / 60) * 6.283, 98, 7]]) {
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(m - Math.sin(a) * 16, m + Math.cos(a) * 16);
      c.lineTo(m + Math.sin(a) * long, m - Math.cos(a) * long);
      c.stroke();
    }
    dot(c, "#241a14", m, m, 9);
  });
  onto(ctx, "notes", (c, w, h) => {
    fill(c, "#e9dfc4", 0, 0, w, h);
    fill(c, "#b9a983", w / 2 - 1, 0, 2, h);
    for (const side of [0, w / 2])
      for (let row = 0; row < 4; row++) {
        for (let k = 0; k < 5; k++) fill(c, "#5b4b38", side + 10, 14 + row * 30 + k * 3.6, w / 2 - 20, 0.8);
        for (let k = 0; k < 7; k++) {
          const [x, y] = [side + 18 + k * 9.6, 14 + row * 30 + Math.floor(seed() * 8) * 1.8];
          dot(c, "#241a14", x, y, 2.4, 1.8);
          fill(c, "#241a14", x + 1.6, y - 10, 0.9, 10);
        }
      }
  });
  // How tall a child was, year after year: the last line is from the week the sea came.
  onto(ctx, "marks", (c, w, h) => {
    fill(c, "#d8ccb0", 0, 0, w, h);
    [[0.93, 1], [0.8, 2], [0.69, 3], [0.6, 4], [0.51, 5], [0.43, 6], [0.35, 7]].forEach(([y, age], i) => {
      c.strokeStyle = ["#2d4f7c", "#a43a28", "#3a5c3a"][i % 3];
      c.lineWidth = 4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(6, h * y + 1);
      c.quadraticCurveTo(20, h * y - 2, 36, h * y);
      c.stroke();
      c.fillStyle = c.strokeStyle;
      c.font = "700 26px 'Alumni Sans', sans-serif";
      c.fillText(String(age), 43, h * y + 9);
    });
  });
  onto(ctx, "mirror", (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    ["#1d3034", "#41605f", "#22363a", "#507170", "#1b2c30"].forEach((colour, i) => g.addColorStop(i / 4, colour));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const edge = seed() ** 2.4 * 0.5;
      const [x, y] = seed() < 0.5 ? [seed() < 0.5 ? edge * w : w - edge * w, seed() * h] : [seed() * w, seed() < 0.5 ? edge * h : h - edge * h];
      dot(c, i % 3 ? "#0f1a1a" : "#3b3a28", x, y, 1 + seed() * 6);
    }
  });
  onto(ctx, "news", (c, w, h) => {
    fill(c, "#d9cfb4", 0, 0, w, h);
    fill(c, "#2c2620", 10, 9, w - 20, 11);
    fill(c, "#6b7f86", 10, 28, 66, 44);
    shape(c, "#2f4a55", [[10, 60], [28, 48], [44, 57], [60, 46], [76, 58], [76, 72], [10, 72]]);
    for (let y = 30; y < h - 8; y += 6) for (const [x, long] of [[84, 30], [120, 30], [10, 66]]) if (x > 80 || y > 78) fill(c, "#5d5445", x, y, long * (0.8 + seed() * 0.2), 2.2);
  });

  // The pictures in the small frames.
  const scene = (name, sky, ground, more) =>
    onto(ctx, name, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h * 0.7);
      g.addColorStop(0, sky[0]);
      g.addColorStop(1, sky[1]);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      fill(c, ground, 0, h * 0.62, w, h);
      more(c, w, h);
    });
  scene("frame1", ["#355f86", "#e39a55"], "#2d5a6e", (c, w, h) => {
    dot(c, "#f6d98c", w * 0.7, h * 0.6, 17);
    fill(c, "#2d5a6e", 0, h * 0.62, w, h);
    for (let i = 0; i < 26; i++) fill(c, i % 2 ? "#e0a868" : "#4b7f8c", seed() * w, h * (0.64 + seed() * 0.34), 12 + seed() * 22, 2);
    shape(c, "#f1e6cc", [[60, 34], [60, 104], [22, 104]]);
    shape(c, "#c9482f", [[65, 46], [65, 104], [104, 104]]);
    shape(c, "#4a2a18", [[18, 110], [112, 110], [96, 126], [34, 126]]);
  });
  scene("frame2", ["#6d5a3a", "#8f7a4e"], "#5b4a30", (c, w, h) => {
    for (const [x, coat, hair] of [[48, "#2d2a2a", "#cfcabd"], [98, "#6b2d38", "#b9b2a4"]]) {
      dot(c, coat, x, h * 0.99, 36, 62);
      dot(c, hair, x, h * 0.44, 21, 23);
      dot(c, "#dcab84", x, h * 0.47, 16, 19);
      for (const s of [-1, 1]) dot(c, "#2a1c14", x + 6 * s, h * 0.46, 1.8);
    }
  });
  scene("frame3", ["#c9b182", "#d9c599"], "#8a5a38", (c, w, h) => {
    dot(c, "#26211f", 72, h * 0.68, 31, 42);
    dot(c, "#26211f", 72, h * 0.36, 24, 21);
    shape(c, "#26211f", [[49, 60], [52, 30], [68, 46]]);
    shape(c, "#26211f", [[95, 60], [92, 30], [76, 46]]);
    for (const s of [-1, 1]) dot(c, "#d8b13c", 72 + 10 * s, h * 0.36, 4.6, 5.4), dot(c, "#111111", 72 + 10 * s, h * 0.36, 1.6, 4.6);
    dot(c, "#efe6d2", 72, h * 0.66, 11, 19);
  });
  scene("frame4", ["#8fb0b8", "#e6d3a5"], "#4f7a63", (c, w, h) => {
    shape(c, "#5f7488", [[-10, 112], [42, 34], [70, 78], [94, 48], [154, 112]]);
    shape(c, "#eee9dc", [[30, 52], [42, 34], [53, 52], [44, 48], [38, 56]]);
    shape(c, "#eee9dc", [[84, 60], [94, 48], [104, 59], [95, 56]]);
    dot(c, "#7fb0b0", 74, h * 0.82, 54, 13);
  });
  scene("frame5", ["#2b3d5b", "#7d6a78"], "#1f3b4c", (c, w, h) => {
    shape(c, "#f3e2a0", [[74, 46], [150, 22], [150, 62]]);
    shape(c, "#e9e0cc", [[62, 122], [84, 122], [80, 56], [66, 56]]);
    for (const y of [68, 90, 110]) shape(c, "#b83c28", [[65, y], [82, y], [83, y + 10], [64, y + 10]]);
    fill(c, "#f7d774", 67, 42, 12, 14);
    shape(c, "#5b2418", [[62, 42], [84, 42], [73, 30]]);
    shape(c, "#2f2a26", [[20, 132], [40, 116], [110, 116], [130, 132]]);
  });
  scene("frame6", ["#d8c7a0", "#cdb588"], "#7c8a5e", (c, w, h) => {
    person(c, { tall: 1, body: "#24242a", hair: "#2c1c12", skirt: false }, 54, h - 14, 136, "#2a1c14");
    person(c, { tall: 0.94, body: "#f3ecdc", hair: "#7a3f1c", skirt: true }, 92, h - 14, 136, "#2a1c14");
    for (let i = 0; i < 7; i++) dot(c, i % 2 ? "#c2452f" : "#e8b04a", 70 + Math.cos(i) * 6, h * 0.6 + Math.sin(i) * 5, 3.4);
  });
  scene("frame7", ["#dcc48e", "#e8d8ae"], "#a86c42", (c, w, h) => {
    c.strokeStyle = "#2d2a2a";
    c.lineWidth = 4;
    for (const x of [42, 104]) c.beginPath(), c.arc(x, h * 0.68, 24, 0, 7), c.stroke();
    c.strokeStyle = "#2f6f7e";
    c.lineWidth = 5;
    c.beginPath();
    for (const [x, y] of [[42, 120], [60, 84], [94, 84], [72, 120], [42, 120]]) c.lineTo(x, y);
    c.moveTo(60, 84), c.lineTo(72, 120), c.moveTo(104, 120), c.lineTo(92, 70), c.lineTo(102, 66);
    c.stroke();
    fill(c, "#5b2f1c", 50, 74, 20, 6);
  });

  // What the child has pinned up: a whale, the family, a flower and the sun over the sea.
  const crayon = (name, draw) =>
    onto(ctx, name, (c, w, h) => {
      fill(c, "#ece4cf", 0, 0, w, h);
      c.lineCap = c.lineJoin = "round";
      draw(c, w, h);
    });
  const line = (c, colour, wide, points) => {
    c.strokeStyle = colour;
    c.lineWidth = wide;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x + seed() * 2, y + seed() * 2) : c.moveTo(x, y)));
    c.stroke();
  };
  crayon("paper1", (c) => {
    dot(c, "#3f6f9c", 78, 72, 50, 27);
    shape(c, "#3f6f9c", [[122, 66], [150, 40], [146, 66], [152, 88]]);
    dot(c, "#ece4cf", 50, 66, 4);
    for (const [a, b] of [[56, 22], [64, 14], [72, 22]]) line(c, "#5aa3c9", 5, [[64, 46], [a, b]]);
  });
  crayon("paper2", (c, w, h) => {
    FAMILY.forEach((one, i) => person(c, one, 26 + i * 36, h - 12, 98, "#2a1c14"));
    line(c, "#6a9a4a", 7, [[6, h - 8], [60, h - 10], [w - 8, h - 8]]);
  });
  crayon("paper3", (c) => {
    line(c, "#4d8a42", 6, [[80, 120], [78, 92], [80, 66]]);
    for (let k = 0; k < 7; k++) dot(c, "#cf4a35", 80 + Math.sin(k * 0.898) * 21, 46 + Math.cos(k * 0.898) * 21, 12);
    dot(c, "#e9b53a", 80, 46, 11);
    dot(c, "#4d8a42", 94, 96, 13, 6);
  });
  crayon("paper4", (c, w) => {
    dot(c, "#e9b53a", 118, 34, 18);
    for (let k = 0; k < 9; k++) line(c, "#e9b53a", 4, [[118 + Math.sin(k * 0.7) * 24, 34 + Math.cos(k * 0.7) * 24], [118 + Math.sin(k * 0.7) * 34, 34 + Math.cos(k * 0.7) * 34]]);
    for (let k = 0; k < 4; k++) line(c, k % 2 ? "#3f6f9c" : "#5aa3c9", 6, Array.from({ length: 9 }, (_, i) => [8 + i * ((w - 16) / 8), 76 + k * 13 + (i % 2) * 7]));
    shape(c, "#b8432c", [[28, 62], [74, 62], [64, 78], [38, 78]]);
    line(c, "#4a2a18", 4, [[51, 62], [51, 30]]);
    shape(c, "#8fb7a0", [[54, 32], [74, 56], [54, 56]]);
  });

  // Three hundred years of water: spots, and the colours a little paler here and there.
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 420; i++) dot(ctx, i % 3 ? "#d8cfae" : "#2c2418", seed() * SHEET[0], seed() * SHEET[1], 2 + seed() ** 3 * 34);
  ctx.globalAlpha = 1;
  return canvas;
}
