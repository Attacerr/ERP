import { readdirSync } from "node:fs";
import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../lib/errors";

// Which app versions the API still serves. Every frozen contract in
// backend/contracts/ (app-<version>.json) is a supported version, so freezing
// a contract and supporting a version are the same decision.
//
// Kept free of config.ts so it can be tested without environment variables.

/** App 1.0.0 was released without the X-App-Version header and can't be changed. */
export const DEFAULT_APP_VERSION = "1.0.0";

const contractFile = /^app-(\d+\.\d+\.\d+)\.json$/;

/** Supported versions from contract file names, e.g. app-1.0.0.json -> 1.0.0. */
export function supportedVersionsFrom(fileNames: string[]): Set<string> {
  const versions = new Set<string>();
  for (const name of fileNames) {
    const match = contractFile.exec(name);
    if (match) versions.add(match[1]);
  }
  return versions;
}

/** Reads the supported versions once, when the server starts. */
export function readSupportedAppVersions(contractsDir: string): Set<string> {
  const versions = supportedVersionsFrom(readdirSync(contractsDir));
  if (versions.size === 0) {
    throw new Error(`No frozen contracts (app-<version>.json) found in ${contractsDir}`);
  }
  return versions;
}

/**
 * Reads `X-App-Version` (missing means 1.0.0), records it on
 * `request.appVersion`, and rejects versions that are no longer supported
 * with 426 app_update_required.
 */
export function requireSupportedAppVersion(supported: ReadonlySet<string>) {
  return (request: Request, _response: Response, next: NextFunction) => {
    const header = request.get("X-App-Version")?.trim();
    const version = header || DEFAULT_APP_VERSION;

    if (!supported.has(version)) {
      throw new HttpError(
        426,
        "app_update_required",
        `This version of the app (${version}) is no longer supported. Update the app to continue.`,
      );
    }

    request.appVersion = version;
    next();
  };
}
