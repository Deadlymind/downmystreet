// The signs and gauges on the glass.
const $ = (id) => document.getElementById(id);
/** One bubble lasts for so many seconds. */
const BUBBLE = 20;

export class Hud {
  constructor() {
    this.root = $("hud");
    this.streetBox = $("street");
    this.airBox = $("air");
    this.deep = $("deep");
    this.goalBox = $("goals");
    this.thumbs = $("touch");
    this.marks = $("marks");
    this.hold = $("hold");
    this.tipBox = $("tip");
    this.radio = $("radio");
    this.outButton = $("out");
    this.photo = $("photo");
    this.markPool = new Map();
    this.queue = [];
    this.until = 0;
    this.last = {};
    this.tanks(240);
    this.airEnd = 400;
    addEventListener("resize", () => !this.root.hidden && this.measure());
  }
  /** Bigger tanks hold more bubbles. */
  tanks(seconds) {
    const n = Math.round(seconds / BUBBLE);
    if (this.bubbles?.length === n) return;
    const list = this.airBox.querySelector("ol");
    this.bubbles = Array.from({ length: n }, () => document.createElement("li"));
    list.replaceChildren(...this.bubbles);
    list.className = n > 16 ? "three" : n > 13 ? "two" : "";
    this.last.air = "";
  }
  show(on) {
    this.root.hidden = !on;
    // Tags of the last dive must not fade out over the next one.
    this.marks.replaceChildren();
    this.markPool.clear();
    this.hold.style.opacity = 0;
    if (on) this.measure();
  }
  /** The button that leads back to the boat, in the house. */
  way(on) {
    this.outButton.hidden = !on;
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
    const all = this.bubbles.length;
    const full = Math.ceil(left * all - 0.001);
    const low = seconds <= 60;
    const key = `${full}|${low}`;
    if (this.last.air !== key) {
      this.last.air = key;
      this.bubbles.forEach((one, i) => {
        one.classList.toggle("gone", all - i > full);
        one.classList.toggle("now", low && all - i === full);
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
  /** Small enamel tags that show the way: [{id, x, y, side, away, angle, text, name, look, strength}] */
  /** Hangs the distance signs on the glass, clear of the list, the round buttons, the line below and each other. */
  marksAt(list, floor, time) {
    const slide = 1 - Math.exp(-9 * Math.max(0, time - (this.hung ?? 0)));
    this.hung = time;
    const taken = [this.goalBox, this.photo, this.thumbs].filter((box) => box.offsetWidth).map((box) => ({ left: box.offsetLeft, right: box.offsetLeft + box.offsetWidth, top: box.offsetTop, foot: box.offsetTop + box.offsetHeight }));
    taken.push({ left: -1e4, right: 1e4, top: floor, foot: 1e4 });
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
      if (one.text.textContent !== mark.text) one.text.textContent = mark.text;
      if (one.name.textContent !== mark.name) one.name.textContent = mark.name;
      one.name.hidden = !mark.name;
      one.tip.style.transform = `rotate(${mark.angle.toFixed(1)}deg)`;
      const look = `${mark.side} ${mark.look}`.trim();
      if (one.box.className !== look) one.box.className = look;
      const size = `${look}|${mark.name}|${mark.text.length}|${innerWidth}`;
      if (one.size !== size) Object.assign(one, { size, w: one.box.offsetWidth, h: one.box.offsetHeight });
      mark.one = one;
      mark.left = Math.max(6, Math.min(innerWidth - one.w - 6, mark.x - (mark.side === "left" ? 0 : mark.side === "right" ? one.w : one.w / 2)));
      mark.right = mark.left + one.w;
      mark.foot = mark.home = mark.away ? mark.y + one.h / 2 : mark.y;
    }
    const beside = (a, b) => a.left > b.right + 8 || a.right < b.left - 8;
    // From the top down every sign makes room below the one above it.
    const shown = list.filter((mark) => mark.strength > 0.1).sort((a, b) => a.foot - a.one.h - b.foot + b.one.h);
    shown.forEach((mark, i) => {
      for (const other of shown.slice(0, i)) if (!beside(mark, other) && mark.foot - mark.one.h < other.foot + 5) mark.foot = other.foot + 5 + mark.one.h;
    });
    // Then from the bottom up they climb over whatever is in the way.
    for (const mark of shown.sort((a, b) => b.foot - a.foot)) {
      for (let i = 0; i < taken.length; i++) {
        const box = taken[i];
        if (beside(mark, box) || mark.foot <= box.top - 5 || mark.foot - mark.one.h >= box.foot + 5) continue;
        mark.foot = box.top - 5;
        i = -1;
      }
      taken.push({ left: mark.left, right: mark.right, top: mark.foot - mark.one.h, foot: mark.foot });
    }
    // They slide to the new place instead of jumping.
    for (const { one, left, foot, home } of list) {
      one.lift = one.lift === undefined ? foot - home : one.lift + (foot - home - one.lift) * slide;
      one.box.style.transform = `translate(${left.toFixed(1)}px,${(home + one.lift - one.h).toFixed(1)}px)`;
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
  /** Is nobody talking, and nothing waiting to be said? */
  free(now) {
    return !this.queue.length && now > this.until + 0.4;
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
