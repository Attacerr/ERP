import { Router } from "express";
import { z } from "zod";
import { conflict } from "../../lib/errors";
import { categoryColumns, toCategory, type CategoryRow } from "../../lib/expenses";
import {
  getRecord,
  insertRecord,
  listQuerySchema,
  listRecords,
  setArchived,
  toPage,
  updateRecord,
} from "../../lib/records";
import { getMembership, requireRole } from "../../middleware/organization";

// Mounted at /organizations/:organizationId/expense-categories behind requireMembership().
export const expenseCategoriesRouter = Router();

const records = { table: "expense_categories", columns: categoryColumns, label: "Category" };

const categorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
});

const isDuplicate = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "23505";

const duplicateName = () => conflict("duplicate_category", "A category with this name already exists");

expenseCategoriesRouter.get("/", async (request, response) => {
  const { organizationId } = getMembership(request);
  const query = listQuerySchema.parse(request.query);
  const rows = await listRecords<CategoryRow>(records, organizationId, query, ["name"]);
  response.json(toPage(rows, query, toCategory));
});

expenseCategoriesRouter.post("/", async (request, response) => {
  const { organizationId } = getMembership(request);
  const body = categorySchema.parse(request.body);

  try {
    const row = await insertRecord<CategoryRow>(records, {
      organization_id: organizationId,
      name: body.name,
    });
    response.status(201).json({ item: toCategory(row) });
  } catch (error) {
    throw isDuplicate(error) ? duplicateName() : error;
  }
});

expenseCategoriesRouter.get("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  const row = await getRecord<CategoryRow>(records, organizationId, request.params.id);
  response.json({ item: toCategory(row) });
});

expenseCategoriesRouter.patch("/:id", async (request, response) => {
  const { organizationId } = getMembership(request);
  const body = categorySchema.parse(request.body);

  try {
    const row = await updateRecord<CategoryRow>(records, organizationId, request.params.id, {
      name: body.name,
    });
    response.json({ item: toCategory(row) });
  } catch (error) {
    throw isDuplicate(error) ? duplicateName() : error;
  }
});

expenseCategoriesRouter.post("/:id/archive", requireRole("owner", "admin"), async (request, response) => {
  const { organizationId } = getMembership(request);
  const row = await setArchived<CategoryRow>(records, organizationId, request.params.id, true);
  response.json({ item: toCategory(row) });
});

expenseCategoriesRouter.post("/:id/restore", requireRole("owner", "admin"), async (request, response) => {
  const { organizationId } = getMembership(request);
  const row = await setArchived<CategoryRow>(records, organizationId, request.params.id, false);
  response.json({ item: toCategory(row) });
});
