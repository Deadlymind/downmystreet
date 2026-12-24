/** What a file from this street is called. */
export const fileName = (street, ending) => `down-my-street-${street.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "postcard"}.${ending}`;

/** Turns what is on screen into a postcard. */
export async function postcard(canvas, { street, town, line }) {
  const w = 1800;
  const h = 1200;
  const rim = 42;
  const card = document.createElement("canvas");
  card.width = w;
  card.height = h;
  const pen = card.getContext("2d");
  pen.fillStyle = "#f4efe2";
  pen.fillRect(0, 0, w, h);
  const iw = w - rim * 2;
  const ih = h - rim * 2;
  const scale = Math.max(iw / canvas.width, ih / canvas.height);
  const sw = iw / scale;
  const sh = ih / scale;
  pen.drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, rim, rim, iw, ih);
  const face = "'Alumni Sans','Segoe UI','Hiragino Sans','Noto Sans',sans-serif";
  const greet = "Greetings from";
  pen.textBaseline = "alphabetic";
  let size = 132;
  pen.font = `700 ${size}px ${face}`;
  const room = iw - 200;
  const wide = pen.measureText(street).width;
  if (wide > room) size *= room / wide;
  pen.font = `700 ${size}px ${face}`;
  const plate = pen.measureText(street).width + 96;
  const x = rim + 56;
  const y = h - rim - 56 - size * 1.36;
  pen.fillStyle = "#f4f3ec";
  pen.beginPath();
  pen.roundRect(x, y, plate, size * 1.36, 14);
  pen.fill();
  pen.fillStyle = "#123a9a";
  pen.beginPath();
  pen.roundRect(x + 9, y + 9, plate - 18, size * 1.36 - 18, 9);
  pen.fill();
  pen.fillStyle = "#f7f6ef";
  pen.fillText(street, x + 48, y + size * 1.02);
  pen.shadowColor = "#04141b";
  pen.shadowBlur = 18;
  pen.font = `600 62px ${face}`;
  pen.fillText(greet, x + 6, y - 28);
  pen.textAlign = "right";
  pen.font = `600 44px ${face}`;
  pen.fillText([town === street ? "" : town, line].filter(Boolean).join(", "), w - rim - 48, rim + 74);
  // The map's makers ask to be named wherever a picture of it goes.
  pen.shadowBlur = 0;
  pen.fillStyle = "#5b584c";
  pen.font = "400 21px 'Atkinson Next','Segoe UI',sans-serif";
  pen.fillText("OpenFreeMap © OpenMapTiles Data from OpenStreetMap", w - rim, h - 14);
  const blob = await new Promise((done) => card.toBlob(done, "image/jpeg", 0.92));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName(street, "jpg");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 20000);
  return card;
}
