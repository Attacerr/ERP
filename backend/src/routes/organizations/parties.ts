import { Router } from "express";
import { partySchema, partyUpdateSchema } from "../../lib/contracts";
import { partyColumns, toParty, type PartyRow } from "../../lib/models";
import {
  getRecord,
  insertRecord,
  listQuerySchema,
  listRecords,
  setArchived,
  toPage,
  updateRecord,
} from "../../lib/records";
import { toColumns } from "../../lib/validation";
import { getAuth } from "../../middleware/auth";
import { getMembership, requireRole } from "../../middleware/organization";

// Customers and suppliers have the same fields and behaviour.

const partyColumnMap = {
  name: "name",
  contactName: "contact_name",
  email: "email",
  phone: "phone",
  addressLine1: "address_line1",
  addressLine2: "address_line2",
  postalCode: "postal_code",
  city: "city",
  countryCode: "country_code",
  notes: "notes",
};

/** Mounted at /organizations/:organizationId/<table> behind requireMembership(). */
export function createPartyRouter(table: "customers" | "suppliers", label: string) {
  const router = Router();
  const records = { table, columns: partyColumns, label };

  router.get("/", async (request, response) => {
    const { organizationId } = getMembership(request);
    const query = listQuerySchema.parse(request.query);

    const rows = await listRecords<PartyRow>(records, organizationId, query, [
      "name",
      "contact_name",
      "email",
    ]);

    response.json(toPage(rows, query, toParty));
  });

  router.post("/", async (request, response) => {
    const { userId } = getAuth(request);
    const { organizationId } = getMembership(request);
    const body = partySchema.parse(request.body);

    const row = await insertRecord<PartyRow>(records, {
      ...toColumns(body, partyColumnMap),
      organization_id: organizationId,
      created_by: userId,
    });

    response.status(201).json({ item: toParty(row) });
  });

  router.get("/:id", async (request, response) => {
    const { organizationId } = getMembership(request);
    const row = await getRecord<PartyRow>(records, organizationId, request.params.id);
    response.json({ item: toParty(row) });
  });

  router.patch("/:id", async (request, response) => {
    const { organizationId } = getMembership(request);
    const body = partyUpdateSchema.parse(request.body);

    const row = await updateRecord<PartyRow>(
      records,
      organizationId,
      request.params.id,
      toColumns(body, partyColumnMap),
    );

    response.json({ item: toParty(row) });
  });

  router.post("/:id/archive", requireRole("owner", "admin"), async (request, response) => {
    const { organizationId } = getMembership(request);
    const row = await setArchived<PartyRow>(records, organizationId, request.params.id, true);
    response.json({ item: toParty(row) });
  });

  router.post("/:id/restore", requireRole("owner", "admin"), async (request, response) => {
    const { organizationId } = getMembership(request);
    const row = await setArchived<PartyRow>(records, organizationId, request.params.id, false);
    response.json({ item: toParty(row) });
  });

  return router;
}
