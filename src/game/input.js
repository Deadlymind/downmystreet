// Mouse, finger and keyboard, turned into what the pilot wants.
const KEYS = { KeyW: "go", ArrowUp: "go", KeyS: "back", ArrowDown: "back", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyE: "up", PageUp: "up", KeyQ: "down", PageDown: "down", KeyC: "down" };

export class Input {
  constructor(stage) {
    this.held = new Set();
    this.pointer = { x: 0, y: 0, down: false, moved: -99, touch: false };
    this.actions = new Map();
    this.on = false;
    const place = (event) => {
      this.pointer.x = (event.clientX / innerWidth) * 2 - 1;
      this.pointer.y = 1 - (event.clientY / innerHeight) * 2;
      this.pointer.touch = event.pointerType === "touch";
      this.pointer.moved = performance.now() / 1000;
    };
    addEventListener("pointermove", (event) => {
      if (!this.pointer.down || event.pointerId === this.pointer.id) place(event);
    });
    stage.addEventListener("pointerdown", (event) => {
      if (this.pointer.down) return;
      place(event);
      this.pointer.id = event.pointerId;
      this.pointer.down = true;
      try {
        stage.setPointerCapture(event.pointerId);
      } catch {}
    });
    const up = (event) => {
      if (event.pointerId === this.pointer.id) this.pointer.down = false;
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    stage.addEventListener("contextmenu", (event) => event.preventDefault());
    addEventListener("keydown", (event) => {
      if (!this.on || event.metaKey || event.ctrlKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName ?? "")) return;
      const name = KEYS[event.code];
      if (name) {
        this.held.add(name);
        event.preventDefault();
      } else if (this.actions.has(event.code)) {
        event.preventDefault();
        if (!event.repeat) this.actions.get(event.code)();
      }
    });
    addEventListener("keyup", (event) => this.held.delete(KEYS[event.code]));
    addEventListener("blur", () => {
      this.held.clear();
      this.pointer.down = false;
    });
  }
  key(code, action) {
    this.actions.set(code, action);
  }
  axis(plus, minus) {
    return (this.held.has(plus) ? 1 : 0) - (this.held.has(minus) ? 1 : 0);
  }
  release() {
    this.held.clear();
    this.pointer.down = false;
  }
}
