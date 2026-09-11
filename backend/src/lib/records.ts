import { z } from "zod";
import { notFound } from "./errors";
import { ilikePattern, type ListQuery } from "./pagination";
import { supabase } from "../supabase";

// Shared list / get / archive helpers for organization-scoped master data.

export { listQuerySchema, toPage } from "./pagination";

interface RecordTable {
  table: string;
  columns: string;
  /** Used in "not found" messages, e.g. "Customer". */
  label: string;
}

export async function listRecords<Row>(
  { table, columns }: RecordTable,
  organizationId: string,
  query: ListQuery,
  searchColumns: string[],
  /** Extra `column = value` filters. */
  filters: Record<string, string> = {},
): Promise<Row[]> {
  let request = supabase
    .from(table)
    .select(columns)
    .eq("organization_id", organizationId)
    .order("name")
    .order("id")
    .range(query.offset, query.offset + query.limit);

  for (const [column, value] of Object.entries(filters)) {
    request = request.eq(column, value);
  }

  request =
    query.status === "archived"
      ? request.not("archived_at", "is", null)
      : request.is("archived_at", null);

  const pattern = query.q ? ilikePattern(query.q) : null;
  if (pattern) {
    request = request.or(searchColumns.map((column) => `${column}.ilike.${pattern}`).join(","));
  }

  const { data, error } = await request;
  if (error) throw error;
  return data as Row[];
}

export async function getRecord<Row>(
  { table, columns, label }: RecordTable,
  organizationId: string,
  id: unknown,
): Promise<Row> {
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) throw notFound(`${label} not found`);

  const { data, error } = await supabase
    .from(table)
    .select(columns)
    .eq("organization_id", organizationId)
    .eq("id", parsedId.data)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw notFound(`${label} not found`);
  return data as Row;
}

export async function insertRecord<Row>(
  { table, columns }: RecordTable,
  values: Record<string, unknown>,
): Promise<Row> {
  const { data, error } = await supabase.from(table).insert(values).select(columns).single();
  if (error) throw error;
  return data as Row;
}

export async function updateRecord<Row>(
  { table, columns, label }: RecordTable,
  organizationId: string,
  id: unknown,
  values: Record<string, unknown>,
): Promise<Row> {
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) throw notFound(`${label} not found`);

  // Nothing to change: return the current record.
  if (Object.keys(values).length === 0) {
    return getRecord<Row>({ table, columns, label }, organizationId, id);
  }

  const { data, error } = await supabase
    .from(table)
    .update(values)
    .eq("organization_id", organizationId)
    .eq("id", parsedId.data)
    .select(columns)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw notFound(`${label} not found`);
  return data as Row;
}

export function setArchived<Row>(
  table: RecordTable,
  organizationId: string,
  id: unknown,
  archived: boolean,
): Promise<Row> {
  return updateRecord<Row>(table, organizationId, id, {
    archived_at: archived ? new Date().toISOString() : null,
  });
}
