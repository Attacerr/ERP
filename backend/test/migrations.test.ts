import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./db";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});

const canExecute = async (role: string, signature: string) => {
  const { rows } = await t.db.query<{ allowed: boolean }>(
    "select has_function_privilege($1, $2, 'execute') as allowed",
    [role, signature],
  );
  return rows[0].allowed;
};

describe("profiles and organizations", () => {
  it("creates a profile with a trimmed name on sign up", async () => {
    const userId = await t.createUser("profile@example.com", "  Pat Profile ");
    const { rows } = await t.db.query("select email, full_name from public.profiles where id = $1", [
      userId,
    ]);
    expect(rows[0]).toEqual({ email: "profile@example.com", full_name: "Pat Profile" });
  });

  it("makes the creator the owner of a new organization", async () => {
    const userId = await t.createUser("owner@example.com");
    const organizationId = await t.createOrganization(userId);
    const { rows } = await t.db.query(
      "select role from public.organization_members where organization_id = $1 and user_id = $2",
      [organizationId, userId],
    );
    expect(rows).toEqual([{ role: "owner" }]);
  });

  it("no longer has VAT on organizations", async () => {
    const { rows } = await t.db.query(
      "select 1 from information_schema.columns where table_name = 'organizations' and column_name = 'vat_number'",
    );
    expect(rows).toHaveLength(0);
  });

  it("applies settings defaults", async () => {
    const organizationId = await t.createOrganization(await t.createUser("defaults@example.com"));
    const { rows } = await t.db.query(
      "select default_payment_terms_days, quote_validity_days from public.organizations where id = $1",
      [organizationId],
    );
    expect(rows[0]).toEqual({ default_payment_terms_days: 14, quote_validity_days: 30 });
  });

  it("only lets the service role call the API functions", async () => {
    const signatures = [
      "public.create_organization(uuid,text,text,text)",
      "public.accept_organization_invite(uuid,text)",
    ];
    for (const signature of signatures) {
      expect(await canExecute("anon", signature)).toBe(false);
      expect(await canExecute("authenticated", signature)).toBe(false);
      expect(await canExecute("service_role", signature)).toBe(true);
    }
  });
});

describe("invites", () => {
  it("accepts a valid invite once", async () => {
    const ownerId = await t.createUser("inviter@example.com");
    const memberId = await t.createUser("Invitee@Example.com");
    const organizationId = await t.createOrganization(ownerId);
    await t.db.query(
      "insert into public.organization_invites (organization_id, code, email) values ($1, 'INVT2345', 'invitee@example.com')",
      [organizationId],
    );

    const accept = (userId: string) =>
      t.db.query("select role from public.accept_organization_invite($1, 'invt2345')", [userId]);

    await expect(accept(ownerId)).rejects.toThrow("invite_email_mismatch");
    expect((await accept(memberId)).rows).toEqual([{ role: "member" }]);
    await expect(accept(memberId)).rejects.toThrow("invite_already_used");
  });

  it("rejects unknown and expired codes", async () => {
    const userId = await t.createUser("expired@example.com");
    const organizationId = await t.createOrganization(userId);
    await t.db.query(
      "insert into public.organization_invites (organization_id, code, expires_at) values ($1, 'EXPD2345', now() - interval '1 day')",
      [organizationId],
    );
    const otherId = await t.createUser("other@example.com");

    await expect(
      t.db.query("select public.accept_organization_invite($1, 'NOPE2345')", [otherId]),
    ).rejects.toThrow("invite_not_found");
    await expect(
      t.db.query("select public.accept_organization_invite($1, 'EXPD2345')", [otherId]),
    ).rejects.toThrow("invite_expired");
  });
});

describe("master data", () => {
  it("stores customers, suppliers and products per organization", async () => {
    const organizationId = await t.createOrganization(await t.createUser("md@example.com"));

    await t.db.query(
      "insert into public.customers (organization_id, name, country_code) values ($1, 'Customer A', 'DK')",
      [organizationId],
    );
    await t.db.query("insert into public.suppliers (organization_id, name) values ($1, 'Supplier A')", [
      organizationId,
    ]);
    const { rows } = await t.db.query<{ kind: string; unit: string; unit_price_minor: number }>(
      "insert into public.products (organization_id, name, unit_price_minor) values ($1, 'Widget', 12550) returning kind, unit, unit_price_minor",
      [organizationId],
    );

    expect(rows[0]).toEqual({ kind: "product", unit: "pcs", unit_price_minor: 12550 });
  });

  it("rejects invalid values", async () => {
    const organizationId = await t.createOrganization(await t.createUser("invalid@example.com"));

    await expect(
      t.db.query("insert into public.customers (organization_id, name) values ($1, '   ')", [
        organizationId,
      ]),
    ).rejects.toThrow(/check constraint/);
    await expect(
      t.db.query(
        "insert into public.customers (organization_id, name, country_code) values ($1, 'X', 'dk')",
        [organizationId],
      ),
    ).rejects.toThrow(/check constraint/);
    await expect(
      t.db.query(
        "insert into public.products (organization_id, name, unit_price_minor) values ($1, 'X', -1)",
        [organizationId],
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("bumps updated_at on update", async () => {
    const organizationId = await t.createOrganization(await t.createUser("updated@example.com"));
    const { rows } = await t.db.query<{ id: string }>(
      "insert into public.customers (organization_id, name, updated_at) values ($1, 'Old', now() - interval '1 hour') returning id",
      [organizationId],
    );
    const { rows: updated } = await t.db.query<{ fresh: boolean }>(
      "update public.customers set name = 'New' where id = $1 returning updated_at > now() - interval '1 minute' as fresh",
      [rows[0].id],
    );
    expect(updated[0].fresh).toBe(true);
  });

  it("supports composite foreign keys scoped to the organization", async () => {
    const { rows } = await t.db.query(`
      select conrelid::regclass::text as table_name
      from pg_constraint
      where contype = 'u'
        and conrelid::regclass::text in ('customers', 'suppliers', 'products')
        and array_length(conkey, 1) = 2
      order by 1
    `);
    expect(rows).toEqual([
      { table_name: "customers" },
      { table_name: "products" },
      { table_name: "suppliers" },
    ]);
  });

  it("hides master data from Data API clients", async () => {
    const userId = await t.createUser("rls@example.com");
    const organizationId = await t.createOrganization(userId);
    await t.db.query("insert into public.customers (organization_id, name) values ($1, 'Hidden')", [
      organizationId,
    ]);

    const visible = await t.asUser(userId, async () => {
      const { rows } = await t.db.query<{ count: number }>(
        "select count(*)::int as count from public.customers",
      );
      return rows[0].count;
    });

    expect(visible).toBe(0);
  });
});
