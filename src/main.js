// Ties the page to the game: the form, the cards and the menu.
import { EXAMPLES, search } from "./map/search.js";
import { SEA } from "./render/water.js";
import { album, clearAlbum, KINDS, met } from "./game/album.js";
import { Game, NAME } from "./game/game.js";
import { pack, unpack } from "./game/letter.js";
import { fileName } from "./game/postcard.js";
import { forget, kept } from "./game/save.js";
import { canFilm, makeVideo } from "./game/video.js";
import { ANIMALS, count } from "./game/words.js";

const $ = (id) => document.getElementById(id);
const { body } = document;
const start = $("start");
const ready = $("ready");
const card = $("card");
const menu = $("menu");
const answers = $("answers");
const note = $("note");
const field = $("address");

/** A button that asks once more before it throws something away. */
function twice(button, sure, action) {
  const label = button.textContent;
  let timer = 0;
  const calm = () => {
    clearTimeout(timer);
    button.textContent = label;
  };
  button.addEventListener("click", () => {
    if (button.textContent === label) {
      button.textContent = sure;
      timer = setTimeout(calm, 5000);
      return;
    }
    calm();
    action();
  });
  button.addEventListener("blur", calm);
}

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
  // Somebody left a message in this link.
  let invited = unpack(location.hash);
  const say = (text, bad = false) => {
    const line = invited ? $("fetch-note") : note;
    line.textContent = text;
    line.classList.toggle("bad", bad);
  };
  const front = () => {
    const title = body.dataset.mode === "title";
    start.hidden = !title || !!invited;
    $("invited").hidden = !title || !invited;
    if (!invited || !title) return;
    const { letter, sign, town, title: name } = invited;
    $("invited-title").textContent = `${letter.name} left you a message`;
    $("invited-text").textContent = `It stands in a bottle at a front door in ${sign || name}${town && town !== sign ? `, ${town}` : ""}, and the sea has covered it for three hundred years. Take the little submarine down and get it.`;
  };
  const forgetLink = () => {
    say("");
    invited = null;
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    front();
  };
  addEventListener("hashchange", () => location.hash.startsWith("#m=") && location.reload());
  $("own").addEventListener("click", () => {
    forgetLink();
    game.sign(NAME);
    field.focus({ preventScroll: true });
  });

  // The streets somebody has already brought something home from: a sign, and a window for each thing.
  const back = () => {
    const list = kept();
    start.classList.toggle("back", list.length > 0);
    $("kept").hidden = !list.length;
    $("animals").hidden = !met();
    $("animals").textContent = `Animals you have met, ${met()} of ${KINDS.length}`;
    $("kept").querySelector("ul").replaceChildren(
      ...list.map((place) => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        const sign = document.createElement("span");
        const windows = document.createElement("i");
        button.type = "button";
        button.title = place.detail || place.town;
        button.setAttribute("aria-label", `${place.name}${place.town && place.town !== place.name ? `, ${place.town}` : ""}. ${place.home.length} of ${place.of} windows lit`);
        sign.className = "sign small";
        sign.textContent = place.name;
        for (let i = 0; i < place.of; i++) windows.append(Object.assign(document.createElement("b"), { className: i < place.home.length ? "lit" : "" }));
        button.append(sign, windows);
        button.addEventListener("click", () => go(place));
        item.append(button);
        return item;
      }),
    );
  };
  twice($("forget"), "Yes, forget them", () => {
    for (const { id } of kept()) forget(id);
    back();
    field.focus({ preventScroll: true });
  });

  const examples = () => {
    back();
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

  /** What the panel says while the buoy waits for you. */
  const tell = () => {
    const { name, town, delivered, targets, done, gateFloor, bottle, guest } = game;
    const deep = Math.round(SEA - Math.max(0, gateFloor));
    const lit = delivered ? (done ? "Every window on the rafts is lit, and the sea down there is all yours." : `${count(delivered)} of ${count(targets.length, true)} windows on the rafts ${delivered === 1 ? "is" : "are"} lit.`) : bottle ? `${bottle.name} stands at the front door, where the chain of this buoy ends.` : "The chain of this buoy ends at your front door.";
    $("depth-line").textContent = `${name || town.town} is ${deep} metres below you. ${lit}`;
    $("over").hidden = !delivered;
    $("invite").hidden = guest;
  };
  twice($("over"), "Yes, put out the lights", () => {
    game.startOver();
    tell();
    $("dive").focus({ preventScroll: true });
  });

  let busy = false;
  const go = async (where) => {
    if (busy) return;
    // Rounded to a metre, so the town is the same one for a friend who comes by link.
    const place = { ...where, lat: +Number(where.lat).toFixed(5), lon: +Number(where.lon).toFixed(5) };
    busy = true;
    game.sound.start();
    game.sound.tink();
    answers.replaceChildren();
    say(`Unfolding the old map of ${place.title}.`);
    try {
      await game.load(place, ({ step }) => {
        if (step === "build") say("Putting the houses back where they stood.");
      });
      tell();
      say("");
      if (game.calm || game.delivered) {
        // Somebody who comes back knows the evening the sea came, and with less motion nothing starts by itself. It waits behind its button.
        game.sign(game.name);
        game.sound.tink();
        game.onMode("ready");
      } else game.watch();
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

  // Down there everything has to be built first. Mostly that is done long before somebody wants to go.
  $("dive").addEventListener("click", async () => {
    const button = $("dive");
    const { look, town } = game;
    if (look.wanted && !look.deep) {
      button.disabled = true;
      button.textContent = "Filling the tanks";
      await look.ready("dive");
      button.disabled = false;
      button.textContent = "Dive";
    }
    if (game.town === town && game.mode === "title") game.dive();
  });
  const leave = () => {
    if (game.bottle) forgetLink();
    game.leave();
    say("");
  };
  $("fetch").addEventListener("click", () => go(invited));
  $("elsewhere").addEventListener("click", leave);

  // The evening the sea came.
  const turn = (box, text) => {
    box.hidden = !text;
    if (!text) return;
    box.firstElementChild.textContent = text;
    box.classList.remove("turn");
    void box.offsetWidth;
    box.classList.add("turn");
  };
  game.onFilm = ({ sign, line }) => {
    if (sign !== undefined) turn($("film-sign"), sign);
    if (line === undefined) return;
    if (line) $("film-line").textContent = line;
    $("film-line").classList.toggle("on", !!line);
  };
  $("skip").addEventListener("click", () => game.cut());
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || game.mode !== "film" || $("video").open) return;
    event.preventDefault();
    game.cut();
  });
  $("again").addEventListener("click", () => game.watch());

  // The same evening as a video, to keep or to send.
  const video = $("video");
  const [stage, screen] = $("reel").children;
  const shapes = [...video.querySelectorAll("[name=shape]")];
  let filming = null;
  let file = null;
  const step = (name, note = "") => {
    video.dataset.step = name;
    $("video-title").textContent = { shape: "Save the film as a video", filming: "The camera is running", done: "Your video is ready" }[name];
    $("video-note").textContent = note;
    $("video-off").textContent = name === "filming" ? "Stop" : "Close";
  };
  const drop = () => {
    filming?.abort();
    filming = file = null;
    screen.pause();
    if (screen.src) URL.revokeObjectURL(screen.src);
    screen.removeAttribute("src");
    screen.load();
  };
  $("keep").hidden = !canFilm();
  $("keep").addEventListener("click", () => {
    $("video-how").textContent = `The wave in ${game.name}, half a minute with sound. It is made on this device and stays here until you send it.`;
    const shape = innerWidth < innerHeight ? "tall" : "wide";
    for (const one of shapes) one.checked = one.value === shape;
    step("shape");
    video.showModal();
    $("video-make").focus({ preventScroll: true });
  });
  $("video-make").addEventListener("click", async () => {
    const shape = shapes.find((one) => one.checked).value;
    const mine = (filming = new AbortController());
    video.dataset.shape = shape;
    $("video-part").value = 0;
    step("filming", "Setting up the camera.");
    $("video-off").focus({ preventScroll: true });
    // The window shows itself first; then the work starts.
    await new Promise((go) => setTimeout(go, 60));
    try {
      const { blob, seconds, ending } = await makeVideo(game, {
        stage,
        tall: shape === "tall",
        signal: mine.signal,
        onPart: (part, length, live) => {
          $("video-part").value = part;
          const note = `${Math.floor(part * length)} of ${length} seconds are filmed.${live ? " Keep this page in front until it is done." : ""}`;
          if ($("video-note").textContent !== note) $("video-note").textContent = note;
        },
      });
      if (filming !== mine) return;
      filming = null;
      file = new File([blob], fileName(game.name, ending), { type: blob.type });
      screen.src = $("video-save").href = URL.createObjectURL(blob);
      $("video-save").download = file.name;
      const send = game.touch && !!navigator.canShare?.({ files: [file] });
      $("video-send").hidden = !send;
      $("video-save").className = send ? "plain" : "enamel";
      step("done", `${seconds} seconds, ${Math.max(1, Math.round(blob.size / 1e6))} MB.`);
      game.sound.tink();
      (send ? $("video-send") : $("video-save")).focus({ preventScroll: true });
    } catch (error) {
      if (filming !== mine) return;
      filming = null;
      console.warn(error);
      step("shape", "The video did not work out in this browser. Try it in a new version of Chrome, Edge or Safari.");
    }
  });
  $("video-send").addEventListener("click", async () => {
    try {
      await navigator.share({ files: [file], title: "Down My Street" });
    } catch (error) {
      if (error?.name !== "AbortError") $("video-note").textContent = "It could not be sent from here. Save it, then send it from your gallery.";
    }
  });
  $("video-other").addEventListener("click", () => {
    drop();
    step("shape");
    $("video-make").focus({ preventScroll: true });
  });
  $("video-off").addEventListener("click", () => video.close());
  video.addEventListener("close", drop);

  game.onMode = (mode) => {
    body.dataset.mode = mode;
    if (mode !== "surface" && mode !== "end") card.hidden = true;
    ready.hidden = mode !== "ready";
    $("film").hidden = mode !== "film";
    game.onFilm({ sign: "", line: "" });
    front();
    if (mode === "film") $("film").focus({ preventScroll: true });
    if (mode === "ready") $("dive").focus({ preventScroll: true });
    if (mode === "dive" || mode === "inside") $("sea").focus?.({ preventScroll: true });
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
    if (menu.open || sheet.open || drawing.open || !["dive", "sink", "inside"].includes(game.mode)) return;
    game.paused = true;
    game.input.release();
    game.input.on = false;
    game.sound.ctx?.suspend().catch(() => {});
    graphics();
    menu.showModal();
  };
  // How much of the realistic look a computer can manage is measured, but everybody may decide for themselves.
  const graphics = () => {
    const { look } = game;
    $("quality").options[0].textContent = look.sure ? "Automatic" : `Automatic, now ${["simple", "lighter", "realistic"][look.level]}`;
    $("quality").value = look.sure ? look.level : "";
  };
  $("quality").addEventListener("change", async ({ target }) => {
    const chosen = game.look.choose(target.value ? Number(target.value) : undefined);
    // The first time this takes a few seconds, and the old picture stays until then.
    if (game.look.turning) $("quality-note").textContent = game.builder.many ? "Getting ready" : "Getting ready. This browser needs about a minute.";
    await chosen;
    $("quality-note").textContent = "";
    graphics();
  });
  // Writing a message for a friend, and reading one.
  const write = $("write");
  const share = game.touch && !!navigator.share;
  $("send").textContent = share ? "Send the link" : "Copy the link";
  game.onInvite = () => {
    const { name } = game;
    $("write-sign").textContent = name;
    $("write-how").textContent = `Your friend lands in ${name} on the evening the sea came, and dives down to the front door. There stands a bottle with your message.`;
    $("sent").textContent = "";
    $("link").hidden = true;
    write.showModal();
    $("write-text").focus({ preventScroll: true });
    write.scrollTop = 0;
  };
  $("invite").addEventListener("click", () => game.onInvite());
  $("write-off").addEventListener("click", () => write.close());
  $("write-text").addEventListener("input", () => {
    $("sent").textContent = "";
    $("link").hidden = true;
  });
  $("letter-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const { place, name, gateFloor } = game;
    const text = $("write-text").value.trim();
    if (!text) {
      $("sent").textContent = "Write a few words first.";
      $("write-text").focus();
      return;
    }
    const link = new URL(pack({ lat: place.lat, lon: place.lon, sign: name, town: place.town, text, name: $("write-name").value }), location.origin + location.pathname).href;
    const deep = Math.round(SEA - Math.max(0, gateFloor));
    try {
      if (share) {
        await navigator.share({ title: "Down My Street", text: `I left you a message at my front door in ${name}. It is ${deep} metres under the sea.`, url: link });
        $("sent").textContent = "On its way.";
      } else {
        await navigator.clipboard.writeText(link);
        $("sent").textContent = "Copied. Now paste it to your friend.";
      }
      game.sound.tink();
    } catch (error) {
      if (error?.name === "AbortError") return;
      $("link").value = link;
      $("link").hidden = false;
      $("link").select();
      $("sent").textContent = "Copy this link and send it to your friend.";
    }
  });
  const sheet = $("letter");
  game.onLetter = ({ text, name }) => {
    $("letter-sign").textContent = game.name;
    $("letter-text").textContent = text;
    $("letter-name").textContent = name;
    $("letter-name").hidden = name === "Somebody";
    game.paused = true;
    game.input.release();
    game.input.on = false;
    sheet.showModal();
    $("letter-on").focus({ preventScroll: true });
    // A long letter on a small screen starts with its first line, not with the button below it.
    sheet.scrollTop = 0;
  };
  $("letter-on").addEventListener("click", () => sheet.close());
  // Somebody who wants to answer needs a front door of their own first.
  game.onAnswer = () => {
    const from = game.bottle?.letter.name;
    leave();
    say(`Find your own street first. Then you can invite ${from && from !== "Somebody" ? from : "your friend"} down to your door.`);
    field.focus({ preventScroll: true });
  };
  $("answer").addEventListener("click", () => {
    sheet.close();
    game.onAnswer();
  });

  // The sheet of paper from the tin box in the house.
  const drawing = $("drawing");
  game.onDrawing = (canvas, text) => {
    drawing.querySelector(".sheet").replaceChildren(canvas);
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "A child’s drawing: this house at the bottom of the sea, four people at its windows, and a small boat with a lamp at the front door.");
    $("drawing-text").lastElementChild.textContent = text;
    game.paused = true;
    game.input.release();
    game.input.on = false;
    drawing.showModal();
    game.sound.voice(text);
    $("drawing-on").focus({ preventScroll: true });
  };
  $("drawing-on").addEventListener("click", () => drawing.close());
  $("drawing-save").addEventListener("click", () => {
    drawing.querySelector("canvas").toBlob((blob) => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = fileName(`${game.name} drawing`, "png");
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 20000);
    });
  });
  $("out").addEventListener("click", () => game.visit?.leave());

  const resume = () => {
    game.paused = false;
    game.input.on = ["dive", "inside"].includes(game.mode);
    game.sound.ctx?.resume().catch(() => {});
  };
  game.onMenu = pause;
  menu.addEventListener("close", resume);
  sheet.addEventListener("close", resume);
  drawing.addEventListener("close", () => {
    game.sound.pick();
    resume();
  });
  $("go-on").addEventListener("click", () => menu.close());
  $("leave").addEventListener("click", () => {
    menu.close();
    leave();
  });
  const hush = () => {
    game.sound.mute(game.sound.on);
    $("hush").textContent = game.sound.on ? "Turn sound off" : "Turn sound on";
    $("hush").setAttribute("aria-pressed", String(!game.sound.on));
  };
  game.onHush = hush;
  $("hush").addEventListener("click", hush);
  document.addEventListener("visibilitychange", () => document.hidden && game.mode !== "film" && pause());

  // The album with everybody who lives down there.
  const book = $("album");
  const leaf = (look, ...parts) => {
    const item = document.createElement("li");
    item.className = look;
    item.append(...parts.map(([tag, text]) => Object.assign(document.createElement(tag), tag === "img" ? { src: text, alt: "", decoding: "async" } : { textContent: text })));
    return item;
  };
  const open = () => {
    const have = album();
    const n = met();
    $("album-count").textContent = n === KINDS.length ? "You have met every one of them." : `${n ? `${n} of ${KINDS.length} are in your album.` : "Your album is still empty."} Which ones you meet depends on what stood in a town: send out a sonar, and those you don’t know yet will answer.`;
    $("prints").replaceChildren(
      // Photos first, then the empty places.
      ...[...KINDS].sort((a, b) => !have[a] - !have[b]).map((kind) => {
        const { name, about, hint } = ANIMALS[kind];
        const page = have[kind];
        if (!page) return leaf("missing", ["p", hint]);
        return leaf("print", ["img", page.photo], ["b", name], ["p", about], ["small", page.street && page.town && page.street !== page.town ? `${page.street}, ${page.town}` : page.street || page.town]);
      }),
    );
    $("album-forget").hidden = !n;
    book.showModal();
    book.scrollTop = 0;
    $("album-off").focus({ preventScroll: true });
  };
  $("animals").addEventListener("click", open);
  $("menu-animals").addEventListener("click", open);
  $("album-off").addEventListener("click", () => book.close());
  twice($("album-forget"), "Yes, throw them away", () => {
    clearAlbum();
    back();
    book.close();
  });
  const photo = $("photo");
  let photoEnds = [];
  game.onPhoto = ({ kind, photo: src, n }) => {
    photoEnds.forEach(clearTimeout);
    photo.hidden = true;
    photo.classList.remove("gone");
    photo.querySelector("img").src = src;
    photo.querySelector("b").textContent = ANIMALS[kind].name;
    photo.querySelector("span").textContent = `${n} of ${KINDS.length} animals`;
    photo.style.setProperty("--list", `${$("goals").offsetHeight}px`);
    void photo.offsetWidth;
    photo.hidden = false;
    photoEnds = [setTimeout(() => photo.classList.add("gone"), 6500), setTimeout(() => (photo.hidden = true), 7000)];
  };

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
  front();
  if (invited) game.sign(invited.sign || invited.title);
  if (location.hash.startsWith("#m=") && !invited) say("This link is damaged. Ask your friend to send it again.", true);
  game.run();
}

begin();
