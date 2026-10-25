import { Router } from "express";
import { z } from "zod";
import { organizationColumns, toOrganization, type OrganizationRow } from "../../lib/models";
import { optionalEmail, optionalText, toColumns } from "../../lib/validation";
import { getAuth } from "../../middleware/auth";
import { getMembership, requireMembership, requireRole } from "../../middleware/organization";
import { supabase } from "../../supabase";
import { dashboardRouter } from "./dashboard";
import { expenseCategoriesRouter } from "./expenseCategories";
import { expensesRouter } from "./expenses";
import { invoicesRouter } from "./invoices";
import { createPartyRouter } from "./parties";
import { productsRouter } from "./products";
import { quotesRouter } from "./quotes";
import { teamRouter } from "./team";

export const organizationsRouter = Router();

const countryCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Country must be a 2-letter ISO code");

const currencyCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code");

const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, "Organization name is required").max(120),
  countryCode,
  currencyCode,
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
    })
    .single<OrganizationRow>();

  if (error) throw error;

  response.status(201).json({
    membership: { role: "owner", organization: toOrganization(data) },
  });
});

// Everything below is scoped to one organization the caller is a member of.
const organizationRouter = Router();
organizationsRouter.use("/:organizationId", requireMembership(), organizationRouter);

async function getOrganization(organizationId: string) {
  const { data, error } = await supabase
    .from("organizations")
    .select(organizationColumns)
    .eq("id", organizationId)
    .single<OrganizationRow>();

  if (error) throw error;
  return data;
}

organizationRouter.get("/", async (request, response) => {
  const { organizationId } = getMembership(request);
  response.json({ organization: toOrganization(await getOrganization(organizationId)) });
});

const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(1, "Organization name is required").max(120),
    countryCode,
    currencyCode,
    addressLine1: optionalText(200),
    addressLine2: optionalText(200),
    postalCode: optionalText(20),
    city: optionalText(100),
    email: optionalEmail(),
    phone: optionalText(40),
    paymentInstructions: optionalText(1000),
    defaultPaymentTermsDays: z.number().int().min(0).max(365),
    quoteValidityDays: z.number().int().min(1).max(365),
  })
  .partial();

const organizationColumnMap = {
  name: "name",
  countryCode: "country_code",
  currencyCode: "currency_code",
  addressLine1: "address_line1",
  addressLine2: "address_line2",
  postalCode: "postal_code",
  city: "city",
  email: "email",
  phone: "phone",
  paymentInstructions: "payment_instructions",
  defaultPaymentTermsDays: "default_payment_terms_days",
  quoteValidityDays: "quote_validity_days",
};

organizationRouter.patch("/", requireRole("owner", "admin"), async (request, response) => {
  const { organizationId } = getMembership(request);
  const values = toColumns(updateOrganizationSchema.parse(request.body), organizationColumnMap);

  if (Object.keys(values).length === 0) {
    response.json({ organization: toOrganization(await getOrganization(organizationId)) });
    return;
  }

  const { data, error } = await supabase
    .from("organizations")
    .update(values)
    .eq("id", organizationId)
    .select(organizationColumns)
    .single<OrganizationRow>();

  if (error) throw error;

  response.json({ organization: toOrganization(data) });
});

organizationRouter.use("/", teamRouter);
organizationRouter.use("/customers", createPartyRouter("customers", "Customer"));
organizationRouter.use("/suppliers", createPartyRouter("suppliers", "Supplier"));
organizationRouter.use("/products", productsRouter);
organizationRouter.use("/quotes", quotesRouter);
organizationRouter.use("/invoices", invoicesRouter);
organizationRouter.use("/expense-categories", expenseCategoriesRouter);
organizationRouter.use("/expenses", expensesRouter);
organizationRouter.use("/", dashboardRouter);
