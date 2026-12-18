import { join } from "node:path";
import cors from "cors";
import express from "express";
import { config } from "./config";
import { readSupportedAppVersions, requireSupportedAppVersion } from "./middleware/appVersion";
import { requireAuth } from "./middleware/auth";
import { errorHandler } from "./middleware/errorHandler";
import { invitesRouter } from "./routes/invites";
import { meRouter } from "./routes/me";
import { organizationsRouter } from "./routes/organizations";
import { supabase } from "./supabase";

const app = express();

// The API authenticates with bearer tokens (no cookies), so permissive CORS
// is safe and lets the Expo web build call it during development.
app.use(cors());
app.use(express.json());

app.get("/health", (_request, response) => {
  response.json({
    status: "ok",
    supabaseConfigured: true,
  });
});

app.get("/health/supabase", async (_request, response) => {
  const { error } = await supabase.from("_health_check").select("*").limit(1);

  // A missing table still proves Supabase answered: 42P01 from Postgres,
  // PGRST205 from newer PostgREST versions.
  if (error && error.code !== "42P01" && error.code !== "PGRST205") {
    response.status(503).json({
      status: "error",
      message: "Supabase is not reachable",
    });
    return;
  }

  response.json({ status: "ok" });
});

// backend/contracts, from both src/ (tsx) and dist/ (node).
const supportedAppVersions = readSupportedAppVersions(join(__dirname, "..", "contracts"));
console.log(`Supported app versions: ${[...supportedAppVersions].join(", ")}`);
const appVersion = requireSupportedAppVersion(supportedAppVersions);

// /health stays outside the version check so the deploy smoke test works.
app.use("/me", appVersion, requireAuth, meRouter);
app.use("/organizations", appVersion, requireAuth, organizationsRouter);
app.use("/invites", appVersion, requireAuth, invitesRouter);

app.use((_request, response) => {
  response
    .status(404)
    .json({ error: { code: "not_found", message: "Route not found" } });
});

app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`API server listening on port ${config.port}`);
});
