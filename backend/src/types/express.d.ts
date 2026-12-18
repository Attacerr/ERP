import type { OrganizationRole } from "../lib/models";

declare global {
  namespace Express {
    interface Request {
      /** The calling app's version, set by requireSupportedAppVersion. */
      appVersion?: string;
      auth?: {
        userId: string;
        email: string;
      };
      membership?: {
        organizationId: string;
        role: OrganizationRole;
      };
    }
  }
}

export {};
