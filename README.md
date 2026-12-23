# Down My Street

Dive to your own town, three hundred years after the sea covered it.

Play it at https://downmystreet.deadlymind.com

Type in an address and a small submarine takes you down to that street. The town is built from the real map: the houses with their outlines, the street names, the school, the pharmacy, the church. The people on the rafts above need four things from down there. Every one you bring up lights a window and improves your boat. But something large moves between the houses, and it comes to light.

## Running locally

You need Node.js 22 or newer and an internet connection for the map. There is nothing to install and nothing to build.

```
node tools/serve.mjs
```

Then open http://localhost:4310. For another port, run `node tools/serve.mjs 8080`.

## Controls

| | Mouse and keyboard | Touch |
| --- | --- | --- |
| Swim | Hold the mouse button and point, or W, A, S, D | Hold a finger where you want to go |
| Up and down | E and Q | Point up or down |
| Sonar | Space | Sonar button |
| Lamp | F | Lamp button |
| Take a picture | P | On the card at the end |
| Pause | Escape | Pause button |

## Where things are

- `src/map` looks up the address, loads the map tiles and turns them into a town: houses, roofs, churches, streets, and the four places to visit. This runs in a worker. Outlines, streets and names are real. Many heights are guessed, because the map does not know them, and windows and colours are invented.
- `src/world` builds everything you see: houses, signs, sea floor, submarine, whales, the Night Bus and the rafts.
- `src/render` holds the water, the lamp with its shadows, and the final picture.
- `src/game` holds the rules, steering, sound, texts and the display. All sounds are made in the browser.
- `vendor` holds three.js 0.188.0 and earcut. `fonts` holds Alumni Sans and Atkinson Hyperlegible Next.

## Checks

`node test/places.mjs` prints what becomes of eight real places. `node test/build.mjs` builds four towns and fails if a corner has an invalid position. Both load map tiles.

`test/play.js` plays the game by itself, on your own computer only, because the online version leaves the tests out. Pick a place on the title page, then run this in the browser console:

```js
const t = await import("/test/play.js");
await t.whole();
```

It ends with "Every window is lit". Reload the page afterwards, because the script stops the game's own clock.

## Going online

Every push to `main` runs `.github/workflows/publish.yml`. It checks the scripts, builds four towns and publishes the game's files as the `live` release. The web server fetches that release within a few minutes.

## Map, privacy and licences

Map tiles come from [OpenFreeMap](https://openfreemap.org) with the [OpenMapTiles](https://www.openmaptiles.org/) schema. The data is from [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

The address goes to OpenStreetMap's public search (Nominatim) when you press "Find it", and at no other time. That service is meant for light use, at most one request per second for the whole app, so a busy site needs its own search server. OpenFreeMap only learns which map tiles are needed, not the address. The game itself stores nothing and has no server of its own.

The licences of three.js and earcut are in `vendor`. Both fonts are under the SIL Open Font License, which is in `fonts`.
