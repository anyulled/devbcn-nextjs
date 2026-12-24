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
    CREATE SCHEMA IF NOT EXISTS private;
    CREATE FUNCTION private.is_global_admin(user_uid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
    CREATE FUNCTION public.is_global_admin(user_uid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    `);
    await pool.query("CREATE OR REPLACE FUNCTION public.is_global_admin(user_uid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$");
    const firstMigration = await readFile(migrationPath("20261218000001_social_planner_schema.sql"), "utf8");
    const claimMigration = await readFile(migrationPath("20261220000001_claim_social_sync.sql"), "utf8");
    const mediaClaimMigration = await readFile(migrationPath("20261221000004_atomic_social_post_media_claim.sql"), "utf8");
    await pool.query(firstMigration);
    await pool.query(claimMigration);
    await pool.query(mediaClaimMigration);
    await pool.query(await readFile(migrationPath("20261221000008_recover_edited_empty_social_slots.sql"), "utf8"));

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

    await context.test("dispatch and media swaps serialize on the parent slot", async () => {
      const {
        rows: [asset],
      } = await pool.query<{ id: string }>(
        "INSERT INTO public.social_media_assets (edition, asset_kind, source_ref, variant, curation_status, storage_status) VALUES ('2027', 'general_flickr', 'before', 'flickr', 'approved', 'active') RETURNING id"
      );
      const {
        rows: [replacement],
      } = await pool.query<{ id: string }>(
        "INSERT INTO public.social_media_assets (edition, asset_kind, source_ref, variant, curation_status, storage_status) VALUES ('2027', 'general_flickr', 'after', 'flickr', 'approved', 'active') RETURNING id"
      );
      const {
        rows: [slot],
      } = await pool.query<{ id: string }>(
        "INSERT INTO public.social_campaign_slots (edition, trigger_type, post_category, trigger_key, scheduled_date, slot_index, media_asset_id) VALUES ('2027', 'general', 'general', 'race-slot', '2027-03-01', 1, $1) RETURNING id",
        [asset.id]
      );
      const {
        rows: [post],
      } = await pool.query<{ id: string }>(
        "INSERT INTO public.social_posts (campaign_slot_id, network, generated_content, content, generation_provider, generation_model, due_at) VALUES ($1, 'linkedin', 'Draft', 'Draft', 'fallback', 'test', '2027-03-01T10:00:00Z') RETURNING id",
        [slot.id]
      );

      const claim = await pool.query<{ claimed: boolean }>(
        "SELECT public.claim_social_post_for_scheduling($1, gen_random_uuid(), $2, 'Draft', false, '2027-03-01T10:00:00Z', 'channel', NULL, now(), now() - interval '5 minutes') AS claimed",
        [post.id, asset.id]
      );
      assert.equal(claim.rows[0]?.claimed, true);
      await assert.rejects(
        pool.query("SELECT public.swap_social_slot_media($1, $2)", [slot.id, replacement.id]),
        /scheduled, dispatching, or needs reconciliation/
      );
    });
  } finally {
    try {
      await pool.end();
    } finally {
      await container.stop();
    }
  }
});
