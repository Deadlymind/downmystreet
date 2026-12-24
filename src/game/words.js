// Everything Mara says over the radio, and the short texts of the game.
export const TALK = {
  sink: "Radio check. This is Mara, up on the rafts. Follow the chain down, it ends at your front door.",
  back: "Radio check. Good to have you back. The chain is where it always was.",
  sinkGuest: "Radio check. This is Mara, up on the rafts. Somebody left a bottle for you down there. Follow the chain, it ends at the right door.",
  whale: "Do you hear that? She's brought her calf this year.",
  dark: "That's the last of the daylight. Your lamp shines where you point.",
  ping: { mouse: "If you get lost, press Space. The whole town will answer.", touch: "If you get lost, press the sonar. The whole town will answer." },
  roof: "There. That roof was yours.",
  roofGuest: "There. That's the house.",
  bottle: "There it is, by the wall. Hold still beside it.",
  read: "Three hundred years it stood there, waiting for you. There's something else by that door, sealed in a jar. Have a look.",
  jar: "Something is standing by the wall, sealed in a jar. Hold still beside it.",
  photo: "A family, squinting into the sun. Three hundred years, and they're still smiling.",
  more: "While you're down there: we need one more thing, close by. I've marked it for you.",
  windows: { mouse: "Wait. Are those lit windows? Nobody has lit a window down there for three hundred years. Lamp off. Press F.", touch: "Wait. Are those lit windows? Nobody has lit a window down there for three hundred years. Lamp off, now." },
  dark2: "Old divers call it the Night Bus. It comes to light, and it hears your sonar. When you see its windows, go dark.",
  hunt: "It has seen you. Lamp off, and drift.",
  lost: "It's lost you. Wait until it's past the corner.",
  bite: "It bit through a tank. Stay by the chain for a moment, it won't come near the iron.",
  shaken: "That shook something out of your basket. It's lying right below you.",
  again: "Got it back. Hold on to it this time.",
  low: "One minute of air. Come up.",
  last: "Come up. Now.",
  out: "I've got you, I'm winching you in. What you carried sank back to where it was.",
  enough: "That's all for this trip. Bring it up.",
  full: "You have everything they asked for. Come home.",
  basket: "Got it. Bring it up when you're ready.",
  round2: "Further out this time. And the Night Bus has been going round and round out there.",
  car: { mouse: "An old divers' trick: swim up to a car and press Space. It still has a spark in it, lights, horn and all. The Night Bus will go for the car, and not for you.", touch: "An old divers' trick: swim up to a car and press the sonar. It still has a spark in it, lights, horn and all. The Night Bus will go for the car, and not for you." },
  round3: "It's night down there now. These are the last ones, and nobody has ever been that far out. Take them one at a time if you like.",
  guard: { mouse: "It's circling right where you need to go. Find a car a street away, press Space beside it, and get out of there.", touch: "It's circling right where you need to go. Find a car a street away, press the sonar beside it, and get out of there." },
  woke: "It's awake! Now get away from there.",
  spark0: "Did that car just blink at you? Three hundred years, and it still has a spark in it.",
  spark: "That car still has a spark in it! Remember that. The Night Bus can't leave a light alone.",
  eaten: "There goes the car. The Night Bus will be chewing for a while. Go!",
  end: "Look up from your dials for a moment. The whole village is awake.",
};

export const FOUND = {
  school: "Give it a nudge. Listen to that, it still rings.",
  pharmacy: "Still sealed. They'll cry in the sick bay, and then they'll count every pill.",
  library: "Dry pages. Somebody closed that lid very carefully.",
  bakery: "Flour, and it's dry. There will be bread tonight.",
  music: "Don't open it down there. Up here we have someone who can play.",
  cinema: "A projector. Half the village has never seen a film.",
  station: "It stopped at six minutes past four. We'll set it going again.",
  worship: "A whole box of candles. The night watch will be pleased.",
  grocery: "Seeds. Put them in the warm, and we'll see who wakes up.",
  hospital: "A surgeon's lamp. Heavier than it looks, isn't it?",
  post: "Letters. Nobody opened them. We'll read every one.",
  toys: "Toys. Don't tell the small ones until you're up here.",
  cafe: "A copper kettle. Finally, something to argue about at breakfast.",
  tools: "Tools. We've been hitting nails with a stone since spring.",
  lodging: "Blankets, and they're dry. You'll have friends for life.",
  museum: "Somebody painted that by hand. We'll give it the best wall we have.",
};
/** For things that come from an ordinary house: what it is decides what Mara says. */
export const FOUND_IN = { tools: FOUND.tools, kettle: FOUND.cafe, books: FOUND.library, blankets: FOUND.lodging, case: FOUND.music, toys: FOUND.toys, jars: FOUND.grocery, candles: FOUND.worship };

/** What people build into your boat, one piece for every thing you bring home. */
export const FITTED = [
  ["a second air tank", "You can stay down longer."],
  ["a new propeller", "You swim faster. Mind the chimneys."],
  ["a bigger bulb", "Your lamp reaches further."],
  ["a third air tank", "You can stay down longer still."],
  ["copper plates", "A bite costs you only half as much air."],
  ["a stronger sonar", "It wakes old cars from twice as far away."],
];

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
export const count = (n, small = false) => (WORDS[n] ? (small ? WORDS[n].toLowerCase() : WORDS[n]) : String(n));
/** "a, b and c" */
export const listed = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
export const upper = (text) => text.replace(/^./u, (one) => one.toUpperCase());
