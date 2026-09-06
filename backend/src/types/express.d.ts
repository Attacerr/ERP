import type { OrganizationRole } from "../lib/models";

declare global {
  namespace Express {
    interface Request {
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
