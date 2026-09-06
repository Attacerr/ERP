import { Router } from "express";
import { z } from "zod";
import { badRequest, conflict, notFound } from "../lib/errors";
import { toOrganization, type OrganizationRole, type OrganizationRow } from "../lib/models";
import { getAuth } from "../middleware/auth";
import { supabase } from "../supabase";

export const invitesRouter = Router();

const acceptInviteSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8}$/, "Invite codes are 8 letters and numbers"),
});

// Maps the exceptions raised by accept_organization_invite() to API errors.
const inviteErrors: Record<string, () => Error> = {
  invite_not_found: () => notFound("This invite code is not valid"),
  invite_already_used: () =>
    conflict("invite_already_used", "This invite has already been used"),
  invite_expired: () => badRequest("invite_expired", "This invite has expired"),
  invite_email_mismatch: () =>
    badRequest("invite_email_mismatch", "This invite was sent to a different email address"),
  already_member: () =>
    conflict("already_member", "You are already a member of this organization"),
};

invitesRouter.post("/accept", async (request, response) => {
  const { userId } = getAuth(request);
  const body = acceptInviteSchema.parse(request.body);

  const { data, error } = await supabase
    .rpc("accept_organization_invite", { p_user_id: userId, p_code: body.code })
    .single<{ organization_id: string; role: OrganizationRole }>();

  if (error) {
    const mapError = inviteErrors[error.message];
    throw mapError ? mapError() : error;
  }

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("id, name, country_code, currency_code, vat_number, created_at")
    .eq("id", data.organization_id)
    .single<OrganizationRow>();

  if (organizationError) throw organizationError;

  response.status(201).json({
    membership: { role: data.role, organization: toOrganization(organization) },
  });
});
