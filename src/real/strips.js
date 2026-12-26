/** Unpacks the photo strips: five grey ones and a coloured one become two blocks of numbers. */
export async function unpack({ base, wide, layers }, canvas) {
  const size = wide * wide * layers * 4;
  const look = new Uint8Array(size);
  const relief = new Uint8Array(size);
  [canvas.width, canvas.height] = [wide, wide * layers];
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  const strip = async ([name, part]) => {
    const answer = await fetch(`${base}${name}-${wide / part}.webp`);
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    return createImageBitmap(await answer.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  };
  const pictures = [["colour", 1], ["hollow", 2], ["side", 1], ["up", 1], ["rough", 2], ["high", 2]].map(strip);
  const pixels = async (k) => {
    const picture = await pictures[k];
    // One after the other, so that no material runs into the next one when it grows.
    const size = picture.width;
    for (let i = 0; i < layers; i++) paint.drawImage(picture, 0, i * size, size, size, 0, i * wide, wide, wide);
    picture.close();
    return paint.getImageData(0, 0, wide, wide * layers).data;
  };
  look.set(await pixels(0));
  for (const [k, block, channel] of [[1, look, 3], [2, relief, 0], [3, relief, 1], [4, relief, 2], [5, relief, 3]]) {
    const from = await pixels(k);
    for (let i = channel, j = 0; i < size; i += 4, j += 4) block[i] = from[j];
  }
  return { look, relief };
}
