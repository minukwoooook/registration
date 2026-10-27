import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { Modal } from "antd";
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

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  // Static Modal.confirm dialogs live outside the rendered tree and close with an animation,
  // so their DOM would leak into the next test.
  Modal.destroyAll();
  document.body.innerHTML = "";
  server.resetHandlers();
});
afterAll(() => server.close());
