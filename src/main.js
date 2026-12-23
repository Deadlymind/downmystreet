// Ties the page to the game: the form, the cards and the menu.
import { EXAMPLES, search } from "./map/search.js";
import { SEA } from "./render/water.js";
import { Game } from "./game/game.js";

const $ = (id) => document.getElementById(id);
const { body } = document;
const start = $("start");
const ready = $("ready");
const card = $("card");
const menu = $("menu");
const answers = $("answers");
const note = $("note");
const field = $("address");

function stop(text) {
  const box = document.createElement("div");
  box.id = "stop";
  const line = document.createElement("p");
  line.className = "lead";
  line.textContent = text;
  box.append(line);
  body.append(box);
}

async function begin() {
  const faces = ["700 40px 'Alumni Sans'", "800 40px 'Alumni Sans'", "600 40px 'Alumni Sans'"];
  await Promise.race([Promise.all(faces.flatMap((face) => [document.fonts.load(face), document.fonts.load(face, "čłőš")])), new Promise((done) => setTimeout(done, 2500))]).catch(() => {});
  let game;
  try {
    game = new Game($("sea"));
  } catch (error) {
    console.error(error);
    stop("This game needs WebGL 2 to draw the sea. Try a newer browser, or turn on hardware acceleration in its settings.");
    return;
  }
  window.__game = game;
  if (game.touch) body.classList.add("touch");
  const say = (text, bad = false) => {
    note.textContent = text;
    note.classList.toggle("bad", bad);
  };

  const examples = () => {
    answers.className = "";
    const lead = document.createElement("span");
    lead.textContent = "Or have a look at";
    answers.replaceChildren(
      lead,
      ...EXAMPLES.map((place) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = place.title;
        button.title = `${place.title}, ${place.detail}`;
        button.addEventListener("click", () => go(place));
        return button;
      }),
    );
  };

  let busy = false;
  const go = async (place) => {
    if (busy) return;
    busy = true;
    game.sound.start();
    game.sound.tink();
    answers.replaceChildren();
    say(`Unfolding the old map of ${place.title}.`);
    try {
      const town = await game.load(place, ({ step }) => {
        if (step === "build") say("Putting the houses back where they stood.");
      });
      const name = place.sign || town.street || place.title;
      game.sign(name);
      game.sound.tink();
      const deep = Math.round(SEA - Math.max(0, game.gateFloor));
      $("depth-line").textContent = `${name} is ${deep} metres below you. The chain of this buoy ends at your front door.`;
      start.hidden = true;
      ready.hidden = false;
      say("");
      $("dive").focus({ preventScroll: true });
    } catch (error) {
      console.warn(error);
      say("The map did not load. Check your connection and try again.", true);
      examples();
    }
    busy = false;
  };

  $("ask").addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = field.value.trim();
    if (!text || busy) return;
    game.sound.start();
    say("Looking it up.");
    answers.replaceChildren();
    try {
      const list = await search(text);
      if (!list.length) {
        say(`Nothing found for “${text}”. Try the street and the town, without the house number.`, true);
        examples();
        return;
      }
      if (list.length === 1) return go(list[0]);
      say("");
      answers.className = "found";
      answers.replaceChildren(
        ...list.slice(0, 4).map((place) => {
          const button = document.createElement("button");
          button.type = "button";
          const name = document.createElement("b");
          const more = document.createElement("small");
          name.textContent = place.title;
          more.textContent = place.detail;
          button.append(name, more);
          button.addEventListener("click", () => go(place));
          return button;
        }),
      );
      answers.querySelector("button").focus({ preventScroll: true });
    } catch (error) {
      console.warn(error);
      say("The search did not answer. Try again in a moment, or pick one of these.", true);
      examples();
    }
  });
  field.addEventListener("input", () => {
    if (answers.className === "found") examples();
    say("");
  });

  $("dive").addEventListener("click", () => game.dive());
  const back = () => {
    game.leave();
    examples();
    say("");
  };
  $("elsewhere").addEventListener("click", back);

  game.onMode = (mode) => {
    body.dataset.mode = mode;
    if (mode !== "surface" && mode !== "end") card.hidden = true;
    ready.hidden = true;
    start.hidden = mode !== "title";
    if (mode === "dive") $("sea").focus?.({ preventScroll: true });
    if (mode === "title") examples();
  };
  game.onCard = ({ title, text, actions }) => {
    $("card-title").textContent = title;
    $("card-text").textContent = text;
    $("card-row").replaceChildren(
      ...actions.map(([label, action, look, stay]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = look;
        button.textContent = label;
        button.addEventListener("click", () => {
          if (!stay) card.hidden = true;
          action();
        });
        return button;
      }),
    );
    card.hidden = false;
    $("card-row").firstElementChild.focus({ preventScroll: true });
  };

  // Pause.
  const pause = () => {
    if (menu.open || !["dive", "sink"].includes(game.mode)) return;
    game.paused = true;
    game.input.release();
    game.input.on = false;
    game.sound.ctx?.suspend().catch(() => {});
    menu.showModal();
  };
  const resume = () => {
    game.paused = false;
    game.input.on = game.mode === "dive";
    game.sound.ctx?.resume().catch(() => {});
  };
  game.onMenu = pause;
  menu.addEventListener("close", resume);
  $("go-on").addEventListener("click", () => menu.close());
  $("leave").addEventListener("click", () => {
    menu.close();
    back();
  });
  const hush = () => {
    game.sound.mute(game.sound.on);
    $("hush").textContent = game.sound.on ? "Turn sound off" : "Turn sound on";
    $("hush").setAttribute("aria-pressed", String(!game.sound.on));
  };
  game.onHush = hush;
  $("hush").addEventListener("click", hush);
  document.addEventListener("visibilitychange", () => document.hidden && pause());

  // Fingers.
  $("t-menu").addEventListener("click", pause);
  $("t-ping").addEventListener("click", () => game.ping());
  $("t-lamp").addEventListener("click", () => game.toggleLamp());
  game.onLamp = (on) => $("t-lamp").setAttribute("aria-pressed", String(on));
  addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch" && !game.touch) {
      game.touch = true;
      body.classList.add("touch");
    }
  });

  examples();
  game.run();
}

begin();
