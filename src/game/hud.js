// The signs and gauges on the glass.
const $ = (id) => document.getElementById(id);
const BUBBLES = 12;

export class Hud {
  constructor() {
    this.root = $("hud");
    this.streetBox = $("street");
    this.airBox = $("air");
    this.deep = $("deep");
    this.goalBox = $("goals");
    this.marks = $("marks");
    this.hold = $("hold");
    this.tipBox = $("tip");
    this.radio = $("radio");
    const list = this.airBox.querySelector("ol");
    this.bubbles = Array.from({ length: BUBBLES }, () => list.appendChild(document.createElement("li")));
    this.markPool = new Map();
    this.queue = [];
    this.until = 0;
    this.last = {};
    this.airEnd = 400;
    addEventListener("resize", () => !this.root.hidden && this.measure());
  }
  show(on) {
    this.root.hidden = !on;
    // Tags of the last dive must not fade out over the next one.
    this.marks.replaceChildren();
    this.markPool.clear();
    this.hold.style.opacity = 0;
    if (on) this.measure();
  }
  /** Where the column of air ends: below it, tags may use the whole width. */
  measure() {
    this.airEnd = this.airBox.offsetTop + this.airBox.offsetHeight;
  }
  street(name) {
    if (this.last.street === name) return;
    this.last.street = name;
    this.streetBox.hidden = !name;
    if (!name) return;
    this.streetBox.firstElementChild.textContent = name;
    this.streetBox.classList.remove("turn");
    void this.streetBox.offsetWidth;
    this.streetBox.classList.add("turn");
  }
  air(left, seconds) {
    const full = Math.ceil(left * BUBBLES - 0.001);
    const low = seconds <= 60;
    const key = `${full}|${low}`;
    if (this.last.air !== key) {
      this.last.air = key;
      this.bubbles.forEach((one, i) => {
        one.classList.toggle("gone", BUBBLES - i > full);
        one.classList.toggle("now", low && BUBBLES - i === full);
      });
      this.airBox.classList.toggle("low", low);
      this.airBox.setAttribute("aria-valuenow", Math.round(left * 100));
    }
  }
  depth(metres) {
    const text = `${Math.max(0, Math.round(metres))} m`;
    if (this.last.depth !== text) this.deep.textContent = this.last.depth = text;
  }
  goals(list) {
    const key = JSON.stringify(list);
    if (this.last.goals === key) return;
    this.last.goals = key;
    this.goalBox.replaceChildren(
      ...list.map(({ name, what, state }) => {
        const row = document.createElement("li");
        row.className = state;
        const words = document.createElement("div");
        const title = document.createElement("b");
        const small = document.createElement("small");
        title.textContent = name;
        small.textContent = state === "home" ? "on the rafts" : state === "basket" ? "in your basket" : what;
        words.append(title, small);
        row.append(document.createElement("i"), words);
        return row;
      }),
    );
  }
  /** Small enamel tags that show the way: [{id, x, y, side, away, angle, text, name, up, strength}] */
  marksAt(list) {
    for (const mark of list) {
      let one = this.markPool.get(mark.id);
      if (!one) {
        const box = document.createElement("div");
        box.innerHTML = '<em></em><span></span><svg viewBox="-8 -8 16 16"><path d="M0 7 -7-5H7z"></path></svg>';
        this.marks.append(box);
        one = { box, name: box.children[0], text: box.children[1], tip: box.children[2] };
        this.markPool.set(mark.id, one);
      }
      one.seen = true;
      one.box.style.opacity = mark.strength.toFixed(2);
      one.box.style.transform = `translate(${mark.x.toFixed(1)}px,${mark.y.toFixed(1)}px) translate(${mark.side === "left" ? "0" : mark.side === "right" ? "-100%" : "-50%"},${mark.away ? "-50%" : "-100%"})`;
      if (one.text.textContent !== mark.text) one.text.textContent = mark.text;
      if (one.name.textContent !== mark.name) one.name.textContent = mark.name;
      one.name.hidden = !mark.name;
      one.tip.style.transform = `rotate(${mark.angle.toFixed(1)}deg)`;
      one.box.className = `${mark.side}${mark.up ? " up" : ""}`;
    }
    for (const one of this.markPool.values()) {
      if (!one.seen) one.box.style.opacity = 0;
      one.seen = false;
    }
  }
  holdAt(x, y, amount) {
    this.hold.style.opacity = amount > 0.01 ? 1 : 0;
    if (amount <= 0.01) return;
    this.hold.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    this.hold.lastElementChild.style.strokeDasharray = `${(amount * 100).toFixed(1)} 100`;
  }
  tip(text, seconds = 7) {
    clearTimeout(this.tipEnd);
    if (text) this.tipBox.textContent = text;
    this.tipBox.classList.toggle("on", !!text);
    if (text) this.tipEnd = setTimeout(() => this.tipBox.classList.remove("on"), seconds * 1000);
  }
  /** Puts a line in the queue of the radio. An urgent one goes first and cuts the others off. */
  say(text, { urgent = false } = {}) {
    if (urgent) {
      this.queue = [];
      this.until = 0;
    }
    this.queue.push(text);
  }
  quiet() {
    this.queue = [];
    this.until = 0;
    this.radio.hidden = true;
    this.tip("");
  }
  update(now, speak) {
    if (now < this.until) return;
    const next = this.queue.shift();
    if (!next) {
      if (!this.radio.hidden && now > this.until) this.radio.hidden = true;
      return;
    }
    this.radio.lastElementChild.textContent = next;
    this.radio.hidden = false;
    speak(next);
    this.until = now + 1.9 + next.length * 0.058;
  }
}
