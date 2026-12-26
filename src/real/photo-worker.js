// Unpacks the photos away from the page.
import { unpack } from "./strips.js";

self.onmessage = async ({ data }) => {
  try {
    const { look, relief } = await unpack(data, new OffscreenCanvas(1, 1));
    self.postMessage({ look, relief }, [look.buffer, relief.buffer]);
  } catch (error) {
    self.postMessage({ failed: String(error?.message ?? error) });
  }
};
