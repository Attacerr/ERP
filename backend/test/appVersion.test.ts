import { join } from "node:path";
import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { HttpError } from "../src/lib/errors";
import {
  readSupportedAppVersions,
  requireSupportedAppVersion,
  supportedVersionsFrom,
} from "../src/middleware/appVersion";
import { errorHandler } from "../src/middleware/errorHandler";

const middleware = requireSupportedAppVersion(new Set(["1.0.0", "1.1.0"]));

function call(headers: Record<string, string>) {
  const request = {
    get: (name: string) => headers[name.toLowerCase()],
  } as unknown as Request;
  const next = vi.fn();
  let error: unknown;
  try {
    middleware(request, {} as Response, next);
  } catch (caught) {
    error = caught;
  }
  return { request, next, error };
}

describe("requireSupportedAppVersion", () => {
  it("treats a missing header as version 1.0.0", () => {
    const { request, next, error } = call({});

    expect(error).toBeUndefined();
    expect(next).toHaveBeenCalledOnce();
    expect(request.appVersion).toBe("1.0.0");
  });

  it("lets a supported version through", () => {
    const { request, next, error } = call({ "x-app-version": "1.1.0" });

    expect(error).toBeUndefined();
    expect(next).toHaveBeenCalledOnce();
    expect(request.appVersion).toBe("1.1.0");
  });

  it("rejects an unsupported version with 426 app_update_required", () => {
    const { next, error } = call({ "x-app-version": "0.9.0" });

    expect(next).not.toHaveBeenCalled();
    expect(error).toBeInstanceOf(HttpError);

    // Through the real error handler, as the client sees it.
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    errorHandler(error, {} as Request, response as unknown as Response, vi.fn());

    expect(response.status).toHaveBeenCalledWith(426);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: "app_update_required",
        message: expect.stringMatching(/0\.9\.0.*no longer supported/),
      },
    });
  });
});

describe("supported versions", () => {
  it("come from the frozen contract file names", () => {
    expect(supportedVersionsFrom(["app-1.0.0.json", "app-1.1.0.json", "README.md", "app-x.json"]))
      .toEqual(new Set(["1.0.0", "1.1.0"]));
    expect(readSupportedAppVersions(join(__dirname, "..", "contracts")).has("1.0.0")).toBe(true);
  });
});
