// The graphics card needs up to some seconds to build one shader. Nobody should sit in front of a frozen page meanwhile.
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

export class Builder {
  constructor(renderer, camera) {
    Object.assign(this, { renderer, camera });
    /** Most browsers build several shaders at once, beside the game. Firefox builds one after the other, and every picture has to wait for it. */
    this.many = !!renderer.getContext().getExtension("KHR_parallel_shader_compile");
    /** Runs while the graphics card has no time for pictures. */
    this.busy = false;
    /** How many orders are not finished. */
    this.open = 0;
    this.last = Promise.resolve();
  }
  /** Builds all that some things are drawn with. The stage is the scene they stand in. */
  build(things, stage = things) {
    this.open++;
    const ready = this.many ? this.renderer.compileAsync(things, this.camera, stage) : this.inTurn(things, stage);
    const end = () => void this.open--;
    ready.then(end, end);
    return ready;
  }
  inTurn(things, stage) {
    const { renderer, camera } = this;
    // They may be made of something else again when it is their turn.
    const list = [];
    things.traverse((one) => {
      const { geometry, material } = one;
      if (material) list.push(Object.assign(Object.create(one), { geometry, material, children: [] }));
    });
    const ready = this.last.then(async () => {
      for (const one of list) {
        const before = renderer.info.programs.length;
        renderer.compile(one, camera, stage);
        if (renderer.info.programs.length > before) await this.done();
      }
    });
    this.last = ready.catch(() => {});
    return ready;
  }
  /** Waits until the graphics card has finished all it was told. The page goes on, only its pictures stand still. */
  async done() {
    const { renderer } = this;
    const gl = renderer.getContext();
    // Firefox hears of it a second late, unless there is something to bring back: one point of the picture.
    renderer.setRenderTarget(null);
    const box = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, box);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.busy = true;
    while (sync && !gl.isContextLost() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) await wait(15);
    this.busy = false;
    gl.deleteSync(sync);
    gl.deleteBuffer(box);
    // One picture in between, so nobody thinks that everything has stopped. It has to be on the screen before the next order, or the page waits for both.
    await Promise.race([new Promise((go) => requestAnimationFrame(() => setTimeout(go, 30))), wait(100)]);
  }
}
