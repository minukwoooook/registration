import "@testing-library/jest-dom/vitest";
import { act, cleanup, configure } from "@testing-library/react";
import { Modal, message } from "antd";
// Tests load antd's CommonJS build (lib), so its test hook must come from the same build.
import { actDestroy as messageActDestroy, actWrapper as messageActWrapper } from "antd/lib/message";
import { createRequire } from "node:module";
import type { Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "../mocks/server";

// Ant Design reads matchMedia for responsive behaviour; jsdom does not provide it.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

// Ant Design's Menu measures overflow with ResizeObserver; jsdom does not provide it.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// A first render often waits for two chained queries plus antd; under full-suite load that
// passes the 1s default of findBy/waitFor. They still finish as soon as the condition holds.
configure({ asyncUtilTimeout: 3000 });

// Static message.success() renders its own React root outside act. When a test ended before
// that render finished, React's scheduler (Node setImmediate, not cleared by jsdom) ran it after
// the environment was torn down: "ReferenceError: window is not defined". Render it inside act
// (the hook below).
//
// antd renders the static message holder in a React root of its own, in a detached
// DocumentFragment, and never unmounts it. jsdom runs its motion on every animation frame, so the
// holder keeps committing after the last test; a commit just before the file's environment is torn
// down leaves React work on Node's setImmediate that then fails with "ReferenceError: window is not
// defined". The holder is created inside that act hook, so keep the roots made there and
// unmount them after each test.
const reactDomClient = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: Element | DocumentFragment, options?: unknown) => Root;
};
const holderRoots = new Set<Root>();
let inMessageAct = false;
const createRoot = reactDomClient.createRoot;
reactDomClient.createRoot = (container, options) => {
  const root = createRoot(container, options);
  if (inMessageAct) holderRoots.add(root);
  return root;
};
messageActWrapper((fn) => {
  inMessageAct = true;
  try {
    act(fn);
  } finally {
    inMessageAct = false;
  }
});

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  // Static Modal.confirm dialogs live outside the rendered tree and close with an animation,
  // so their DOM would leak into the next test.
  Modal.destroyAll();
  // Its close timer would otherwise fire, and re-render, after the test.
  message.destroy();
  // Unmount the message holder while its portal is still in the body, and let the next static
  // message build a new holder.
  act(() => holderRoots.forEach((root) => root.unmount()));
  holderRoots.clear();
  messageActDestroy();
  document.body.innerHTML = "";
  server.resetHandlers();
});
afterAll(() => server.close());
