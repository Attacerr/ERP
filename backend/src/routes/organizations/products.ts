import { Router } from "express";
import { z } from "zod";
import { productColumns, productKinds, toProduct, type ProductRow } from "../../lib/models";
import {
  getRecord,
  insertRecord,
  listQuerySchema,
  listRecords,
  setArchived,
  toPage,
  updateRecord,
} from "../../lib/records";
import { optionalText, toColumns } from "../../lib/validation";
import { getAuth } from "../../middleware/auth";
import { getMembership, requireRole } from "../../middleware/organization";

// Mounted at /organizations/:organizationId/products behind requireMembership().
export const productsRouter = Router();

const records = { table: "products", columns: productColumns, label: "Product" };

const productSchema = z.object({
  kind: z.enum(productKinds).default("product"),
  name: z.string().trim().min(1, "Name is required").max(200),
  description: optionalText(2000),
  unit: z.string().trim().min(1, "Unit is required").max(20).default("pcs"),
  unitPriceMinor: z
    .number()
    .int("Price must be a whole number of minor units")
    .min(0, "Price can't be negative")
    .max(100_000_000_000),
  sku: optionalText(64),
});

const productColumnMap = {
  kind: "kind",
  name: "name",
  description: "description",
  unit: "unit",
  unitPriceMinor: "unit_price_minor",
  sku: "sku",
};

const listProductsSchema = listQuerySchema.extend({
  kind: z.enum(productKinds).optional(),
});

productsRouter.get("/", async (request, response) => {
  const { organizationId } = getMembership(request);
  const query = listProductsSchema.parse(request.query);

  const rows = await listRecords<ProductRow>(
    records,
    organizationId,
    query,
    ["name", "sku", "description"],
    query.kind ? { kind: query.kind } : undefined,
  );

  response.json(toPage(rows, query, toProduct));
});

productsRouter.post("/", async (request, response) => {
  const { userId } = getAuth(request);
  const { organizationId } = getMembership(request);
  const body = productSchema.parse(request.body);

  const row = await insertRecord<ProductRow>(records, {
    ...toColumns(body, productColumnMap),
    organization_id: organizationId,
    created_by: userId,
  });

  response.status(201).json({ item: toProduct(row) });
});

productsRouter.get("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  const row = await getRecord<ProductRow>(records, organizationId, request.params.id);
  response.json({ item: toProduct(row) });
});

productsRouter.patch("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  // .partial() keeps defaults, so strip them: only send what the client sent.
  const body = productSchema
    .extend({
      kind: z.enum(productKinds),
      unit: z.string().trim().min(1, "Unit is required").max(20),
    })
    .partial()
    .parse(request.body);

  const row = await updateRecord<ProductRow>(
    records,
    organizationId,
    request.params.id,
    toColumns(body, productColumnMap),
  );

  response.json({ item: toProduct(row) });
});

productsRouter.post("/:id/archive", requireRole("owner", "admin"), async (request, response) => {
  const { organizationId } = getMembership(request);
  const row = await setArchived<ProductRow>(records, organizationId, request.params.id, true);
  response.json({ item: toProduct(row) });
});

productsRouter.post("/:id/restore", requireRole("owner", "admin"), async (request, response) => {
  const { organizationId } = getMembership(request);
  const row = await setArchived<ProductRow>(records, organizationId, request.params.id, false);
  response.json({ item: toProduct(row) });
});
