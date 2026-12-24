// Puts finished pictures and sound into one .mp4 file: exactly what a file with one video and one sound track needs.
const join = (parts) => {
  const out = new Uint8Array(parts.reduce((sum, one) => sum + one.length, 0));
  let at = 0;
  for (const one of parts) {
    out.set(one, at);
    at += one.length;
  }
  return out;
};
const u8 = (...list) => Uint8Array.from(list);
const u16 = (...list) => join(list.map((v) => u8(v >> 8, v)));
const u32 = (...list) => join(list.map((v) => u8(v >>> 24, v >>> 16, v >>> 8, v)));
const text = (words) => Uint8Array.from(words, (letter) => letter.charCodeAt(0));
const none = (n) => new Uint8Array(n);
const box = (type, ...parts) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(type), body]);
};
/** A box with a version in its highest byte and flags below it. */
const full = (type, flags, ...parts) => box(type, u32(flags), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
/** Equal values in a row are written once, with their number. */
const runs = (list) => {
  const out = [];
  for (const v of list) {
    if (out.length && out.at(-1)[1] === v) out.at(-1)[0]++;
    else out.push([1, v]);
  }
  return out;
};

const PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 };
const TRANSFER = { bt709: 1, smpte170m: 6, linear: 8, "iec61966-2-1": 13, pq: 16, hlg: 18 };
const COLORS = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, "bt2020-ncl": 9 };

/** H.264 pictures. The config is the one the encoder hands out with its first picture. */
export function pictures(samples, fps, config, width, height) {
  const { primaries, transfer, matrix, fullRange } = config.colorSpace ?? {};
  const known = primaries in PRIMARIES && transfer in TRANSFER && matrix in COLORS;
  const color = known ? [box("colr", text("nclx"), u16(PRIMARIES[primaries], TRANSFER[transfer], COLORS[matrix]), u8(fullRange ? 0x80 : 0))] : [];
  const entry = box("avc1", none(6), u16(1), none(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), none(32), u16(0x18, 0xffff), box("avcC", bytesOf(config.description)), ...color);
  // Some encoders hand the pictures out in another order than they are shown.
  return { kind: "vide", scale: fps * 512, entry, width, height, samples: samples.map((one, i) => ({ ...one, long: 512, shift: Math.round((one.at * fps) / 1e6 - i) * 512 })) };
}

/** AAC or Opus sound. */
export function sound(samples, rate, config) {
  const about = config.description ? bytesOf(config.description) : none(0);
  const head = [none(6), u16(1), none(8), u16(config.numberOfChannels, 16, 0, 0), u32(rate * 65536)];
  let entry;
  if (config.codec === "opus") {
    // The browser gives the head of an Ogg file, which counts its bytes the other way round.
    const view = about.length > 18 ? new DataView(about.buffer, about.byteOffset, about.length) : null;
    entry = box("Opus", ...head, box("dOps", u8(0, config.numberOfChannels), u16(view?.getUint16(10, true) ?? 312), u32(view?.getUint32(12, true) ?? rate), u16(0), u8(0)));
  } else {
    const item = (tag, ...parts) => {
      const body = join(parts);
      return join([u8(tag, body.length), body]);
    };
    const decoder = item(4, u8(0x40, 0x15, 0, 0, 0), u32(0, 0), item(5, about));
    entry = box("mp4a", ...head, full("esds", 0, item(3, u16(0), u8(0), decoder, item(6, u8(2)))));
  }
  return { kind: "soun", scale: rate, entry, width: 0, height: 0, samples: samples.map((one) => ({ ...one, key: true, shift: 0, long: Math.round((one.long * rate) / 1e6) })) };
}

const bytesOf = (data) => (ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data));

/** The finished file. Its table of contents stands in front, so it starts to play before it is all there. */
export function mp4(tracks) {
  // Pictures and sound of the same second lie side by side.
  const parts = [];
  for (const [n, track] of tracks.entries()) {
    let time = 0;
    let part = null;
    track.parts = [];
    for (const one of track.samples) {
      const second = Math.floor(time / track.scale);
      if (part?.second !== second) {
        part = { second, n, list: [], at: 0 };
        track.parts.push(part);
        parts.push(part);
      }
      part.list.push(one);
      time += one.long;
    }
    track.long = time;
  }
  parts.sort((a, b) => a.second - b.second || a.n - b.n);
  let size = 0;
  for (const part of parts) {
    part.at = size;
    for (const one of part.list) size += one.data.length;
  }
  const long = Math.max(...tracks.map((track) => Math.round((track.long / track.scale) * 1000)));
  const first = box("ftyp", text("isom"), u32(0x200), text("isomiso2avc1mp41"));
  const table = (from) =>
    box(
      "moov",
      full("mvhd", 0, u32(0, 0, 1000, long, 0x10000), u16(0x100), none(10), MATRIX, none(24), u32(tracks.length + 1)),
      ...tracks.map((track, i) => {
        const { samples, kind, scale } = track;
        const order = samples.some((one) => one.shift) ? [full("ctts", 0x1000000, u32(samples.length), ...samples.map((one) => u32(1, one.shift)))] : [];
        const keys = samples.flatMap((one, k) => (one.key ? [k + 1] : []));
        const starts = keys.length < samples.length ? [full("stss", 0, u32(keys.length, ...keys))] : [];
        const lengths = runs(samples.map((one) => one.long));
        let chunk = 1;
        const counts = runs(track.parts.map((part) => part.list.length)).map(([n, count]) => {
          const at = chunk;
          chunk += n;
          return u32(at, count, 1);
        });
        const list = box("stbl", full("stsd", 0, u32(1), track.entry), full("stts", 0, u32(lengths.length), ...lengths.map((one) => u32(...one))), ...order, ...starts, full("stsc", 0, u32(counts.length), ...counts), full("stsz", 0, u32(0, samples.length, ...samples.map((one) => one.data.length))), full("stco", 0, u32(track.parts.length, ...track.parts.map((part) => from + part.at))));
        return box(
          "trak",
          full("tkhd", 3, u32(0, 0, i + 1, 0, long), none(8), u16(0, 0, kind === "soun" ? 0x100 : 0, 0), MATRIX, u32(track.width * 65536, track.height * 65536)),
          box("mdia", full("mdhd", 0, u32(0, 0, scale, track.long), u16(0x55c4, 0)), full("hdlr", 0, u32(0), text(kind), none(12), text(kind === "vide" ? "Pictures\0" : "Sound\0")), box("minf", kind === "vide" ? full("vmhd", 1, none(8)) : full("smhd", 0, none(4)), box("dinf", full("dref", 0, u32(1), full("url ", 1))), list)),
        );
      }),
    );
  const from = first.length + table(0).length + 8;
  return new Blob([first, table(from), u32(size + 8), text("mdat"), ...parts.flatMap((part) => part.list.map((one) => one.data))], { type: "video/mp4" });
}
