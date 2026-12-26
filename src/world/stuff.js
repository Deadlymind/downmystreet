// What the things in your house are made of. Only the realistic look asks for it: it takes the right photo, the right
// shine and the right kind of dirt for each of them.
export const STUFF = ["wood", "paint", "metal", "china", "enamel", "cloth", "paper", "rubber", "wicker", "sand", "leaf", "flesh", "crust", "sponge"];

const WOODS = new Set(["#6b4124", "#2b1911", "#b07a40", "#4a2b17", "#341a10", "#44230f", "#5a2f18", "#7a4a2a", "#8c5833", "#7d4a25", "#dccba0", "#b99f6c", "#d9c08a", "#e4cf9c", "#b99a5e", "#c79a5c", "#6b3a1c"]);
const METALS = new Set(["#c4923a", "#c9c6bb", "#d0cdc4", "#1c2022", "#2a2f31", "#20272a", "#15191a", "#2b3032", "#a8752c", "#a87a30", "#b08836"]);

/** Mostly the colour and the shine tell what it is. `usual` is what the dull parts of a piece are made of. */
export function stuffOf(color, gloss, through, usual = "paint") {
  if (WOODS.has(color)) return "wood";
  if (METALS.has(color)) return "metal";
  if (through > 0.1 && gloss < 0.4) return "cloth";
  return gloss > 0.62 ? "china" : gloss > 0.19 ? "paint" : usual;
}
