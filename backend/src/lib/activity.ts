import { supabase } from "../supabase";

export interface ActivityInput {
  organizationId: string;
  actorId: string;
  kind: string;
  entityType: "quote" | "invoice" | "expense";
  entityId: string;
  summary: string;
  amountMinor?: number | null;
}

/**
 * Adds an entry to the organization's activity feed. Called after a change
 * has succeeded; a failure here is logged but never fails the request.
 */
export async function recordActivity(input: ActivityInput) {
  const { error } = await supabase.from("activity_events").insert({
    organization_id: input.organizationId,
    actor_id: input.actorId,
    kind: input.kind,
    entity_type: input.entityType,
    entity_id: input.entityId,
    summary: input.summary.slice(0, 300),
    amount_minor: input.amountMinor ?? null,
  });

  if (error) console.error("Could not record activity", input.kind, error);
}
