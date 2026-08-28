import express from "express";
import { config } from "./config";
import { supabase } from "./supabase";

const app = express();

app.use(express.json());

app.get("/health", (_request, response) => {
  response.json({
    status: "ok",
    supabaseConfigured: true,
  });
});

app.get("/health/supabase", async (_request, response) => {
  const { error } = await supabase.from("_health_check").select("*").limit(1);

  if (error && error.code !== "42P01") {
    response.status(503).json({
      status: "error",
      message: "Supabase is not reachable",
    });
    return;
  }

  response.json({ status: "ok" });
});

app.listen(config.port, () => {
  console.log(`API server listening on port ${config.port}`);
});
