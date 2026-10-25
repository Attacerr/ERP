import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const migrationsDir = join(__dirname, "..", "supabase", "migrations");

/**
 * In-memory Postgres (PGlite) with the bits of Supabase our migrations rely
 * on stubbed out (roles, auth.users, auth.uid()), and every migration applied
 * in order.
 */
export async function createTestDb() {
  const db = new PGlite();

  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users (
      id uuid primary key default gen_random_uuid(),
      email text,
      raw_user_meta_data jsonb not null default '{}'
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create schema storage;
    create table storage.buckets (
      id text primary key,
      name text not null,
      public boolean default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
  `);

  const migrations = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of migrations) {
    await db.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }

  const createUser = async (email: string, fullName = "") => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      [email, JSON.stringify({ full_name: fullName })],
    );
    return rows[0].id;
  };

  const createOrganization = async (userId: string, name = "Acme") => {
    const { rows } = await db.query<{ id: string }>(
      "select id from public.create_organization($1, $2, 'DK', 'DKK')",
      [userId, name],
    );
    return rows[0].id;
  };

  /** Runs `fn` as an authenticated Data API user, like a client would. */
  const asUser = async <T>(userId: string, fn: () => Promise<T>) => {
    await db.exec(`
      grant usage on schema public, auth to authenticated;
      grant select on all tables in schema public to authenticated;
      grant execute on function auth.uid() to authenticated;
    `);
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
    await db.exec("set role authenticated");
    try {
      return await fn();
    } finally {
      await db.exec("reset role");
    }
  };

  return { db, createUser, createOrganization, asUser };
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;
