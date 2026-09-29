import { afterEach, describe, expect, it } from "vitest";
import { getUserId, initUserIdFromUrl, setUserId } from "./session";

describe("session (user ID kept in memory, D4)", () => {
  afterEach(() => setUserId(null));

  it("takes the user ID from the ?userId= query parameter", () => {
    initUserIdFromUrl("?userId=pm01&x=1");
    expect(getUserId()).toBe("pm01");
  });

  it("has no user when the parameter is missing", () => {
    initUserIdFromUrl("?x=1");
    expect(getUserId()).toBeNull();
  });

  it("treats an empty parameter as no user", () => {
    initUserIdFromUrl("?userId=");
    expect(getUserId()).toBeNull();
  });
});
