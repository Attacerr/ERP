import { Router } from "express";
import { z } from "zod";
import {
  toOrganization,
  toProfile,
  type OrganizationRole,
  type OrganizationRow,
  type ProfileRow,
} from "../lib/models";
import { getAuth } from "../middleware/auth";
import { supabase } from "../supabase";

export const meRouter = Router();

const profileColumns = "id, email, full_name";

async function getOrCreateProfile(userId: string, email: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select(profileColumns)
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (error) throw error;
  if (data) return data;

  // Users created before the profiles trigger existed won't have a row yet.
  const { data: created, error: insertError } = await supabase
    .from("profiles")
    .upsert({ id: userId, email })
    .select(profileColumns)
    .single<ProfileRow>();

  if (insertError) throw insertError;
  return created;
}

meRouter.get("/", async (request, response) => {
  const { userId, email } = getAuth(request);

  const [profile, memberships] = await Promise.all([
    getOrCreateProfile(userId, email),
    supabase
      .from("organization_members")
      .select(
        "role, organization:organizations(id, name, country_code, currency_code, vat_number, created_at)",
      )
      .eq("user_id", userId)
      .order("created_at"),
  ]);

  if (memberships.error) throw memberships.error;

  const rows = memberships.data as unknown as {
    role: OrganizationRole;
    organization: OrganizationRow;
  }[];

  response.json({
    profile: toProfile(profile),
    memberships: rows.map((row) => ({
      role: row.role,
      organization: toOrganization(row.organization),
    })),
  });
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(120),
});

meRouter.patch("/", async (request, response) => {
  const { userId, email } = getAuth(request);
  const body = updateProfileSchema.parse(request.body);

  await getOrCreateProfile(userId, email);

  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: body.fullName })
    .eq("id", userId)
    .select(profileColumns)
    .single<ProfileRow>();

  if (error) throw error;

  response.json({ profile: toProfile(data) });
});
