import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ width: 4000, manipulateErr: false }));

vi.mock("react-native", () => ({
  Image: {
    getSize: (_uri: string, ok: (w: number, hh: number) => void, err: () => void) =>
      h.width > 0 ? ok(h.width, h.width) : err(),
  },
}));
vi.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: (_uri: string) => ({
      resize: () => ({
        renderAsync: () =>
          h.manipulateErr
            ? Promise.reject(new Error("boom"))
            : Promise.resolve({ saveAsync: () => Promise.resolve({ uri: "file://resized.jpg" }) }),
      }),
    }),
  },
}));

import { downscalePhoto } from "./resize-photo";

afterEach(() => { h.width = 4000; h.manipulateErr = false; });

describe("downscalePhoto", () => {
  it("resizes a photo wider than the cap and returns the new uri", async () => {
    expect(await downscalePhoto("file://big.jpg", 1600)).toBe("file://resized.jpg");
  });
  it("returns the original untouched when it's already within the cap (no upscale)", async () => {
    h.width = 1200;
    expect(await downscalePhoto("file://small.jpg", 1600)).toBe("file://small.jpg");
  });
  it("returns the original when the size can't be read", async () => {
    h.width = 0;
    expect(await downscalePhoto("file://unknown.jpg")).toBe("file://unknown.jpg");
  });
  it("fails open to the original uri if manipulation throws", async () => {
    h.manipulateErr = true;
    expect(await downscalePhoto("file://big.jpg", 1600)).toBe("file://big.jpg");
  });
});
