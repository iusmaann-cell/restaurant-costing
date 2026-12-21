// Prisma 7 CLI config: tells `prisma generate` / `prisma migrate` where the
// schema and database are. On Railway, DATABASE_URL is a real env variable,
// so the dotenv calls below are no-ops there.
import { config as loadEnv } from "dotenv";
import { defineConfig, env } from "prisma/config";

loadEnv({ path: ".env.local" });
loadEnv();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: env("DATABASE_URL") },
});
