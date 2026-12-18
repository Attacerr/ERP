import { z } from "zod";

// Query parsing and paging for list endpoints. Kept free of the Supabase
// client so it can be unit tested without environment variables.

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["active", "archived"]).default("active"),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

export interface Page<T> {
  items: T[];
  nextOffset: number | null;
}

/**
 * Builds a PostgREST `ilike` pattern. Characters with special meaning in the
 * `or=(...)` filter syntax or in LIKE patterns are dropped from the search.
 */
export function ilikePattern(search: string): string | null {
  const cleaned = search.replace(/[%_*,()\\:"]/g, " ").trim();
  return cleaned ? `*${cleaned}*` : null;
}

/** Fetches `limit + 1` rows so we know whether there is another page. */
export function toPage<Row, Item>(
  rows: Row[],
  { limit, offset }: Pick<ListQuery, "limit" | "offset">,
  map: (row: Row) => Item,
): Page<Item> {
  return {
    items: rows.slice(0, limit).map(map),
    nextOffset: rows.length >= limit ? offset + limit : null,
  };
}
