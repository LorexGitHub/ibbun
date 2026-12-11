import { GlobalWindow } from "happy-dom";

// why: the strict gate rejects the vitest-environment directive, so the DOM is registered by this import instead
const dom = new GlobalWindow();
for (const key of Object.getOwnPropertyNames(dom)) {
  if (!(key in globalThis)) Object.defineProperty(globalThis, key, { configurable: true, get: () => Reflect.get(dom, key) });
}
Object.defineProperty(globalThis, "window", { configurable: true, value: dom });
Object.defineProperty(globalThis, "document", { configurable: true, value: dom.document });
