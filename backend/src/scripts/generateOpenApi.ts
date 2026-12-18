import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import {
  itemResponse,
  listResponse,
  partyResponseSchema,
  partySchema,
  partyUpdateSchema,
  productResponseSchema,
  productSchema,
  productUpdateSchema,
} from "../lib/contracts";

// Writes the API contract as an OpenAPI 3.0 file:
//   npx tsx src/scripts/generateOpenApi.ts contracts/app-1.0.0.json
//
// The same input always gives the same file (no timestamps, fixed info), so a
// frozen file can be diffed against a fresh one to catch breaking changes.
//
// Scope of this first version: request bodies, success responses and path
// parameters only. Query parameters, error responses and authentication are
// not described yet.

type Method = "get" | "post" | "patch";

interface Endpoint {
  method: Method;
  /** Express-style path, e.g. /organizations/:organizationId/products/:id */
  path: string;
  operationId: string;
  request?: z.ZodType;
  status: 200 | 201;
  response: z.ZodType;
}

interface ResourceSchemas {
  create: z.ZodType;
  update: z.ZodType;
  item: z.ZodType;
}

/** The six endpoints every master-data resource has. */
function resourceEndpoints(resource: string, schemas: ResourceSchemas): Endpoint[] {
  const base = `/organizations/:organizationId/${resource}`;
  const item = itemResponse(schemas.item);

  return [
    { method: "get", path: base, operationId: `${resource}.list`, status: 200, response: listResponse(schemas.item) },
    { method: "post", path: base, operationId: `${resource}.create`, request: schemas.create, status: 201, response: item },
    { method: "get", path: `${base}/:id`, operationId: `${resource}.get`, status: 200, response: item },
    { method: "patch", path: `${base}/:id`, operationId: `${resource}.update`, request: schemas.update, status: 200, response: item },
    { method: "post", path: `${base}/:id/archive`, operationId: `${resource}.archive`, status: 200, response: item },
    { method: "post", path: `${base}/:id/restore`, operationId: `${resource}.restore`, status: 200, response: item },
  ];
}

const party = { create: partySchema, update: partyUpdateSchema, item: partyResponseSchema };

const endpoints: Endpoint[] = [
  ...resourceEndpoints("products", {
    create: productSchema,
    update: productUpdateSchema,
    item: productResponseSchema,
  }),
  ...resourceEndpoints("customers", party),
  ...resourceEndpoints("suppliers", party),
];

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Drops keys that only add noise to contract diffs, at every depth. */
function stripKeys(value: Json): Json {
  if (Array.isArray(value)) {
    return value.map(stripKeys);
  }
  if (value !== null && typeof value === "object") {
    const result: { [key: string]: Json } = {};
    for (const [key, child] of Object.entries(value)) {
      if (key !== "additionalProperties" && key !== "$schema") {
        result[key] = stripKeys(child);
      }
    }
    return result;
  }
  return value;
}

/** Sets `additionalProperties: false` on every object schema, at every depth. */
function closeObjects(value: Json): Json {
  if (Array.isArray(value)) {
    return value.map(closeObjects);
  }
  if (value !== null && typeof value === "object") {
    const result: { [key: string]: Json } = {};
    for (const [key, child] of Object.entries(value)) {
      result[key] = closeObjects(child);
    }
    if (result.type === "object") {
      result.additionalProperties = false;
    }
    return result;
  }
  return value;
}

// The two directions differ. The backend must keep accepting what older apps
// send, while older apps must tolerate new fields in responses. So requests
// are closed objects: a new optional field widens what is accepted (not a
// break), while open request objects would make any newly typed field look
// like a narrowing. Responses stay open.
//
// Requests are described by what clients send (io: "input"); without it zod
// can't represent the transforms in optionalText, and it doesn't write
// additionalProperties itself in that mode. Responses use the default.
const requestSchema = (schema: z.ZodType) =>
  closeObjects(stripKeys(z.toJSONSchema(schema, { target: "openapi-3.0", io: "input" }) as Json));
const responseSchema = (schema: z.ZodType) =>
  stripKeys(z.toJSONSchema(schema, { target: "openapi-3.0" }) as Json);

const toOpenApiPath = (path: string) => path.replace(/:(\w+)/g, "{$1}");

const pathParameters = (path: string): Json[] =>
  [...path.matchAll(/:(\w+)/g)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: { type: "string" },
  }));

function buildDocument(list: Endpoint[]): Json {
  const paths: { [path: string]: { [method: string]: Json } } = {};

  for (const endpoint of list) {
    const operation: { [key: string]: Json } = {
      operationId: endpoint.operationId,
      parameters: pathParameters(endpoint.path),
    };
    if (endpoint.request) {
      operation.requestBody = {
        required: true,
        content: { "application/json": { schema: requestSchema(endpoint.request) } },
      };
    }
    operation.responses = {
      [String(endpoint.status)]: {
        description: endpoint.status === 201 ? "Created" : "OK",
        content: { "application/json": { schema: responseSchema(endpoint.response) } },
      },
    };

    const path = toOpenApiPath(endpoint.path);
    paths[path] ??= {};
    paths[path][endpoint.method] = operation;
  }

  return {
    openapi: "3.0.3",
    info: { title: "ERP API", version: "1.0.0" },
    paths,
  };
}

const outputArgument = process.argv[2];
if (!outputArgument) {
  console.error("Usage: tsx src/scripts/generateOpenApi.ts <output.json>");
  process.exit(1);
}

const outputPath = resolve(outputArgument);
const document = buildDocument(endpoints);

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`);

console.log(`Wrote ${endpoints.length} operations to ${outputPath}`);
