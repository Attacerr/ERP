import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { forbidden, notFound } from "../lib/errors";
import type { OrganizationRole } from "../lib/models";
import { supabase } from "../supabase";
import { getAuth } from "./auth";

const organizationIdSchema = z.uuid();

/**
 * Loads the caller's membership for `:organizationId` and rejects the request
 * unless the caller has one of `roles` (any role when omitted).
 */
export function requireMembership(...roles: OrganizationRole[]) {
  return async (request: Request, _response: Response, next: NextFunction) => {
    const { userId } = getAuth(request);
    const organizationId = organizationIdSchema.safeParse(
      request.params.organizationId,
    );

    if (!organizationId.success) {
      throw notFound("Organization not found");
    }

    const { data, error } = await supabase
      .from("organization_members")
      .select("role")
      .eq("organization_id", organizationId.data)
      .eq("user_id", userId)
      .maybeSingle<{ role: OrganizationRole }>();

    if (error) {
      throw error;
    }

    // Respond with 404 rather than 403 so non-members can't probe for ids.
    if (!data) {
      throw notFound("Organization not found");
    }

    if (roles.length > 0 && !roles.includes(data.role)) {
      throw forbidden();
    }

    request.membership = { organizationId: organizationId.data, role: data.role };
    next();
  };
}

/** Use after `requireMembership()` to restrict a route to some roles. */
export function requireRole(...roles: OrganizationRole[]) {
  return (request: Request, _response: Response, next: NextFunction) => {
    if (!roles.includes(getMembership(request).role)) {
      throw forbidden();
    }
    next();
  };
}

export function getMembership(request: Request) {
  if (!request.membership) {
    throw forbidden();
  }
  return request.membership;
}
