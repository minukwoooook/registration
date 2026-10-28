import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCompactEditor } from "./useCompactEditor";

it("follows the 850px media query and removes its listener on unmount", () => {
  const listeners = new Set<() => void>();
  const media = {
    matches: false,
    addEventListener: vi.fn((_event, fn: () => void) => listeners.add(fn)),
    removeEventListener: vi.fn((_event, fn: () => void) => listeners.delete(fn)),
  };
  const match = vi.spyOn(window, "matchMedia").mockReturnValue(media as unknown as MediaQueryList);
  const { result, unmount } = renderHook(useCompactEditor);
  expect(match).toHaveBeenCalledWith("(max-width: 850px)");
  expect(result.current).toBe(false);
  act(() => {
    media.matches = true;
    listeners.forEach((fn) => fn());
  });
  expect(result.current).toBe(true);
  act(() => {
    media.matches = false;
    listeners.forEach((fn) => fn());
  });
  expect(result.current).toBe(false);
  unmount();
  expect(listeners.size).toBe(0);
  match.mockRestore();
});
