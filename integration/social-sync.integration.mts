import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const migrationPath = (name: string) => fileURLToPath(new URL(`supabase/migrations/${name}`, root));
const testPath = (name: string) => fileURLToPath(new URL(`supabase/tests/${name}`, root));

test("social sync claims work against PostgreSQL 16", async (context) => {
  const container = await new PostgreSqlContainer("postgres:16").start();
  const pool = new Pool({ connectionString: container.getConnectionUri(), max: 16 });
  try {
    await pool.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth;
    CREATE SCHEMA storage;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text);
    CREATE PUBLICATION supabase_realtime;
    CREATE FUNCTION public.is_global_admin(user_uid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    `);
    const firstMigration = await readFile(migrationPath("20261218000001_social_planner_schema.sql"), "utf8");
    const claimMigration = await readFile(migrationPath("20261220000001_claim_social_sync.sql"), "utf8");
    await pool.query(firstMigration);
    await pool.query(claimMigration);

    await context.test("claim migration SQL passes", async () => {
      const claimSqlTest = await readFile(testPath("claim_social_sync.sql"), "utf8");
      await pool.query(claimSqlTest);
    });

    await context.test("sixteen concurrent cron/manual claims return one owner", async () => {
      const claims = await Promise.all(
        Array.from({ length: 16 }, (_, index) =>
          pool.query<{ run_id: string; created: boolean }>("SELECT * FROM public.claim_social_sync($1, $2, NULL)", [
            "concurrent-sync",
            index % 2 === 0 ? "cron" : "manual",
          ])
        )
      );

      const rows = claims.flatMap((result) => result.rows);
      assert.equal(rows.length, 16);
      assert.equal(rows.filter((row) => row.created).length, 1);
      assert.equal(new Set(rows.map((row) => row.run_id)).size, 1);
    });
  } finally {
    try {
      await pool.end();
    } finally {
      await container.stop();
    }
  }
});
