# Down My Street

Dive to your own town, three hundred years after the sea covered it.

Play it at https://downmystreet.deadlymind.com

Type in an address. First you see that street on the evening the sea came, as a short film that you can save as a video. Then, three hundred years later, a small submarine takes you down to it. The town is built from the real map: the houses with their outlines, the street names, the school, the pharmacy, the church.

Your front door is open. The boat does not fit through, but the eye on its hose does, and it swims through the hall, up the stairs and into every room. The rooms are invented. Something waits at the very top.

The people on the rafts above need seven things from down there. You bring them up over about three dives, and each dive goes further out and later into the night. Every thing lights a window and improves your boat. But something large moves between the houses, and it comes to light. When it is near, wake an old car with your sonar: its lights and horn lead the animal away from you.

What else lives down there depends on your town, because the map decides. Where there are rails, a train has turned into an eel and still comes through as the 6:04. At the supermarket a crab carries a shopping trolley. The school trip, the books of the library, the museum whale and a church window that got away are down there too, each of them where such a place really stands. Some of them help you, some hide you from the Night Bus, and you should stay out of the way of one of them. The first time you meet an animal, the boat takes a photo for your album. There are twelve.

You can leave a message in a bottle at your front door and send a friend the link. Your friend lands in your street and has to dive down to read it.

Plaster, brick, roof tiles, cobbles, sand, moss and rust come from photos of the real thing. The corals, the animals and the sea are made by the game itself. All this takes a fairly strong graphics card, so the game measures yours on the title page and picks one of three pictures: realistic, lighter or simple. Phones start with the lighter one and smaller photos. You can choose for yourself in the pause menu, under "Graphics".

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
| Sonar, and waking an old car | Space | Sonar button |
| Lamp | F | Lamp button |
| Out of the house | B, or the button | "Back to the boat" button |
| Take a picture | P | On the card at the end |
| Graphics | In the pause menu, or L for the simple picture and back | In the pause menu |
| Pause | Escape | Pause button |

## Where things are

- `src/map` looks up the address, loads the map tiles and turns them into a town: houses, roofs, churches, streets, and the seven places to visit. This runs in a worker. Outlines, streets and names are real. Many heights are guessed, because the map does not know them, and windows and colours are invented.
- `src/map/dens.js` looks for the places in a town where an animal can live. No town gets more than seven of them and a letterbox.
- `src/wild` holds the animals, one file for each of them. `draw.js` draws them in the worker, `skin.js` gives all of them one shader, and `wild.js` lets them live and notices who meets whom.
- `src/world` builds everything you see: houses, signs, sea floor, submarine, whales, the Night Bus and the rafts. `rooms.js` plans the inside of your house behind its real front, `furniture.js` fills it, and `inside.js` puts it on screen.
- `src/render` holds the water, the light in the rooms, the lamp with its shadows, and the final picture. `builder.js` hands the shaders to the graphics card without stopping the page.
- `src/real` is the realistic picture. `look.js` gives everything in the scene a better material, adds window frames, broken edges and corals near the boat, and can take all of it off again. It also decides how much of this a computer can manage. `photos` holds the twelve materials, each in three sizes, and `tools/photos.mjs` made them from the originals.
- `src/game` holds the rules, the film of the evening the sea came, steering, sound, texts and the display. `visit.js` is the way through your house, and `video.js` turns the film into a file, on your own device. `save.js` remembers how far you got, `album.js` keeps the photos of the animals, and `letter.js` packs a message into a link. All sounds are made in the browser.
- `vendor` holds three.js 0.188.0 and earcut. `fonts` holds Alumni Sans and Atkinson Hyperlegible Next.

## Checks

`node test/places.mjs` prints what becomes of eight real places. `node test/build.mjs` builds four towns and fails if a corner has an invalid position. Both load map tiles.

`test/play.js` plays the game by itself, on your own computer only, because the online version leaves the tests out. Pick a place on the title page, then run this in the browser console:

```js
const t = await import("/test/play.js");
await t.whole();
```

It dives as often as it has to and ends with "Every window is lit". Reload the page afterwards, because the script stops the game's own clock.

To start with a certain picture, add `?look=full`, `?look=light` or `?look=old` to the address.

To see the inside of a house, use `await t.visit(51.7655, -1.2655, "Oxford"); await t.goIn();` instead.

## Going online

Every push to `main` runs `.github/workflows/publish.yml`. It checks the scripts, builds four towns and publishes the game's files as the `live` release. The web server fetches that release within a few minutes. On the way `tools/preload.mjs` writes a list of all scripts into the page, so that browsers fetch them at once and not one after the other.

## Map, privacy and licences

Map tiles come from [OpenFreeMap](https://openfreemap.org) with the [OpenMapTiles](https://www.openmaptiles.org/) schema. The data is from [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

The address goes to OpenStreetMap's public search (Nominatim) when you press "Find it", and at no other time. That service is meant for light use, at most one request per second for the whole app, so a busy site needs its own search server. OpenFreeMap only learns which map tiles are needed, not the address.

The game has no server of its own. What you brought home in each town is kept in your browser's local storage, for up to eight towns, and "Forget these" on the title page deletes it. The photos of the animals are kept in the same place until you throw them away in the album. A message for a friend travels inside the link, after the `#`, which browsers do not send to a server. Anyone who has the link can read the message and see which house it is.

The licences of three.js and earcut are in `vendor`. Both fonts are under the SIL Open Font License, which is in `fonts`. The photos of the materials are from [Poly Haven](https://polyhaven.com) and in the public domain ([CC0](https://polyhaven.com/license)). `photos/list.json` says which ones they are.
