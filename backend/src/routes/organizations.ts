import { randomInt } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { forbidden, HttpError, notFound } from "../lib/errors";
import {
  toInvite,
  toOrganization,
  type OrganizationInviteRow,
  type OrganizationRole,
  type OrganizationRow,
} from "../lib/models";
import { getAuth } from "../middleware/auth";
import { getMembership, requireMembership } from "../middleware/organization";
import { supabase } from "../supabase";

export const organizationsRouter = Router();

const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, "Organization name is required").max(120),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Country must be a 2-letter ISO code"),
  currencyCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code"),
  vatNumber: z.string().trim().max(40).optional(),
});

organizationsRouter.post("/", async (request, response) => {
  const { userId } = getAuth(request);
  const body = createOrganizationSchema.parse(request.body);

  const { data, error } = await supabase
    .rpc("create_organization", {
      p_user_id: userId,
      p_name: body.name,
      p_country_code: body.countryCode,
      p_currency_code: body.currencyCode,
      p_vat_number: body.vatNumber ?? null,
    })
    .single<OrganizationRow>();

  if (error) throw error;

  response.status(201).json({
    membership: { role: "owner", organization: toOrganization(data) },
  });
});

organizationsRouter.get(
  "/:organizationId/members",
  requireMembership(),
  async (request, response) => {
    const { organizationId } = getMembership(request);

    const { data, error } = await supabase
      .from("organization_members")
      .select("id, user_id, role, created_at, profile:profiles(full_name, email)")
      .eq("organization_id", organizationId)
      .order("created_at");

    if (error) throw error;

    const rows = data as unknown as {
      id: string;
      user_id: string;
      role: OrganizationRole;
      created_at: string;
      profile: { full_name: string; email: string };
    }[];

    response.json({
      members: rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        role: row.role,
        fullName: row.profile.full_name,
        email: row.profile.email,
        joinedAt: row.created_at,
      })),
    });
  },
);

const inviteColumns = "id, code, role, email, created_at, expires_at";

organizationsRouter.get(
  "/:organizationId/invites",
  requireMembership("owner", "admin"),
  async (request, response) => {
    const { organizationId } = getMembership(request);

    const { data, error } = await supabase
      .from("organization_invites")
      .select(inviteColumns)
      .eq("organization_id", organizationId)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .overrideTypes<OrganizationInviteRow[], { merge: false }>();

    if (error) throw error;

    response.json({ invites: data.map(toInvite) });
  },
);

const createInviteSchema = z.object({
  role: z.enum(["admin", "member"]).default("member"),
  email: z.email("Enter a valid email").trim().toLowerCase().optional(),
});

// Unambiguous characters only (no 0/O, 1/I/L) since codes are typed by hand.
const inviteCodeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateInviteCode() {
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += inviteCodeAlphabet[randomInt(inviteCodeAlphabet.length)];
  }
  return code;
}

organizationsRouter.post(
  "/:organizationId/invites",
  requireMembership("owner", "admin"),
  async (request, response) => {
    const { userId } = getAuth(request);
    const { organizationId, role } = getMembership(request);
    const body = createInviteSchema.parse(request.body ?? {});

    if (body.role === "admin" && role !== "owner") {
      throw forbidden("Only owners can invite admins");
    }

    // Retry in the unlikely event of a code collision.
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error } = await supabase
        .from("organization_invites")
        .insert({
          organization_id: organizationId,
          code: generateInviteCode(),
          role: body.role,
          email: body.email ?? null,
          created_by: userId,
        })
        .select(inviteColumns)
        .single<OrganizationInviteRow>();

      if (!error) {
        response.status(201).json({ invite: toInvite(data) });
        return;
      }

      if (error.code !== "23505") throw error;
    }

    throw new HttpError(500, "invite_code_unavailable", "Could not create invite, try again");
  },
);

organizationsRouter.delete(
  "/:organizationId/invites/:inviteId",
  requireMembership("owner", "admin"),
  async (request, response) => {
    const { organizationId } = getMembership(request);
    const inviteId = z.uuid().safeParse(request.params.inviteId);

    if (!inviteId.success) throw notFound("Invite not found");

    const { data, error } = await supabase
      .from("organization_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", inviteId.data)
      .eq("organization_id", organizationId)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .select("id");

    if (error) throw error;
    if (data.length === 0) throw notFound("Invite not found");

    response.status(204).end();
  },
);
