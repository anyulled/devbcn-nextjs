INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'social_media_assets',
  'social_media_assets',
  true,
  2000000,
  ARRAY['image/png', 'image/jpeg']
) ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Social media assets are viewable by everyone" ON storage.objects FOR SELECT
USING (bucket_id = 'social_media_assets');

CREATE POLICY "Global admins can upload social media assets" ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'social_media_assets' AND is_global_admin(auth.uid()));

CREATE POLICY "Global admins can update social media assets" ON storage.objects FOR UPDATE
USING (bucket_id = 'social_media_assets' AND is_global_admin(auth.uid()))
WITH CHECK (bucket_id = 'social_media_assets' AND is_global_admin(auth.uid()));

CREATE POLICY "Global admins can delete social media assets" ON storage.objects FOR DELETE
USING (bucket_id = 'social_media_assets' AND is_global_admin(auth.uid()));

CREATE TABLE social_planner_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  buffer_organization_id TEXT,
  global_system_prompt TEXT NOT NULL DEFAULT '',
  weekday_slot_times TEXT[] NOT NULL DEFAULT ARRAY['10:00', '16:00'] CHECK (array_length(weekday_slot_times, 1) = 2),
  buffer_tag_mappings JSONB NOT NULL DEFAULT '{}'::jsonb,
  flickr_source_year INT NOT NULL DEFAULT 2026 CHECK (flickr_source_year BETWEEN 2023 AND 2035),
  flickr_reuse_cooldown_days INT NOT NULL DEFAULT 14 CHECK (flickr_reuse_cooldown_days >= 0),
  card_expiration_days INT NOT NULL DEFAULT 30 CHECK (card_expiration_days >= 1),
  general_expiration_days INT NOT NULL DEFAULT 180 CHECK (general_expiration_days >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO social_planner_settings (id, global_system_prompt)
VALUES (
  1,
  'Write authentic, concise, developer-first social posts for DevBcn (Barcelona Developers Conference). Keep facts exact and avoid hype.'
)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE social_channel_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  network TEXT NOT NULL UNIQUE CHECK (network IN ('instagram', 'linkedin', 'twitter', 'bluesky')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  buffer_channel_id TEXT,
  buffer_channel_name TEXT,
  channel_prompt TEXT NOT NULL DEFAULT '',
  max_chars INT NOT NULL CHECK (max_chars > 0),
  verified_at TIMESTAMPTZ
);

INSERT INTO social_channel_settings (network, max_chars, channel_prompt) VALUES
  ('instagram', 2200, 'Visual-first caption, warm community tone, concise CTA and relevant developer hashtags.'),
  ('linkedin', 3000, 'Professional engineering and conference community tone with clear takeaway and speaker/sponsor mentions.'),
  ('twitter', 280, 'Punchy single-post hook under 280 characters with link and 1-2 focused hashtags.'),
  ('bluesky', 300, 'Conversational open-tech community update under 300 characters.')
ON CONFLICT (network) DO NOTHING;

CREATE TABLE social_media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition VARCHAR(50) NOT NULL,
  asset_kind TEXT NOT NULL CHECK (asset_kind IN ('speaker_card', 'sponsor_card', 'general_flickr', 'ai_composite')),
  source_ref TEXT NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('cutout', 'circle', 'sponsor', 'flickr', 'ai_composite')),
  curation_status TEXT NOT NULL DEFAULT 'pending' CHECK (curation_status IN ('pending', 'approved', 'rejected')),
  storage_status TEXT NOT NULL DEFAULT 'remote_only' CHECK (storage_status IN ('remote_only', 'pending_upload', 'active', 'archived', 'expired')),
  storage_path TEXT,
  public_url TEXT,
  remote_preview_url TEXT,
  vision_description TEXT,
  vision_tags TEXT[] NOT NULL DEFAULT '{}',
  has_sponsor_logo_warning BOOLEAN NOT NULL DEFAULT false,
  buffer_asset_id TEXT,
  last_used_at TIMESTAMPTZ,
  usage_count INT NOT NULL DEFAULT 0,
  gdrive_file_id TEXT,
  gdrive_web_view_link TEXT,
  archived_at TIMESTAMPTZ,
  expired_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (edition, asset_kind, source_ref, variant)
);

CREATE INDEX social_media_assets_planner_idx
  ON social_media_assets (edition, asset_kind, curation_status, storage_status, last_used_at ASC NULLS FIRST);

CREATE TABLE social_campaign_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition VARCHAR(50) NOT NULL,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('ticket_start', 'ticket_countdown', 'cfp_start', 'cfp_end', 'sponsor', 'speaker', 'general')),
  post_category TEXT NOT NULL CHECK (post_category IN ('ticket', 'cfp', 'sponsor', 'speaker', 'general')),
  trigger_key TEXT NOT NULL,
  entity_id TEXT,
  scheduled_date DATE NOT NULL,
  slot_index SMALLINT NOT NULL CHECK (slot_index IN (1, 2)),
  media_asset_id UUID REFERENCES social_media_assets(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'partially_scheduled', 'scheduled', 'discarded')),
  announced_at TIMESTAMPTZ,
  facts_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX social_campaign_slots_active_slot_idx
  ON social_campaign_slots (edition, scheduled_date, slot_index)
  WHERE status <> 'discarded';

CREATE UNIQUE INDEX social_campaign_slots_trigger_key_idx
  ON social_campaign_slots (edition, trigger_key)
  WHERE NOT (trigger_type = 'general' AND status = 'discarded');

CREATE INDEX social_campaign_slots_calendar_idx
  ON social_campaign_slots (edition, scheduled_date, status);

CREATE TABLE social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_slot_id UUID NOT NULL REFERENCES social_campaign_slots(id) ON DELETE CASCADE,
  network TEXT NOT NULL CHECK (network IN ('instagram', 'linkedin', 'twitter', 'bluesky')),
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'scheduling', 'scheduled', 'failed', 'needs_reconciliation', 'discarded')),
  generated_content TEXT NOT NULL,
  content TEXT NOT NULL,
  was_edited BOOLEAN NOT NULL DEFAULT false,
  generation_provider TEXT NOT NULL CHECK (generation_provider IN ('groq', 'openai', 'gemini', 'fallback')),
  generation_model TEXT NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  buffer_channel_id TEXT,
  buffer_tag_id TEXT,
  buffer_post_id TEXT,
  scheduling_attempt_id UUID,
  scheduling_started_at TIMESTAMPTZ,
  last_error TEXT,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  scheduled_at TIMESTAMPTZ,
  UNIQUE (campaign_slot_id, network)
);

CREATE INDEX social_posts_status_due_idx
  ON social_posts (status, due_at);

CREATE TABLE social_style_examples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  network TEXT NOT NULL CHECK (network IN ('instagram', 'linkedin', 'twitter', 'bluesky')),
  post_category TEXT NOT NULL CHECK (post_category IN ('ticket', 'cfp', 'sponsor', 'speaker', 'general')),
  source TEXT NOT NULL CHECK (source IN ('buffer_history', 'approved_post')),
  external_id TEXT,
  content TEXT NOT NULL,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX social_style_examples_external_idx
  ON social_style_examples (network, post_category, external_id)
  WHERE external_id IS NOT NULL;

CREATE TABLE social_llm_generation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_slot_id UUID REFERENCES social_campaign_slots(id) ON DELETE SET NULL,
  post_id UUID REFERENCES social_posts(id) ON DELETE SET NULL,
  media_asset_id UUID REFERENCES social_media_assets(id) ON DELETE SET NULL,
  task_type TEXT NOT NULL CHECK (task_type IN ('copy', 'vision', 'image')),
  provider TEXT NOT NULL CHECK (provider IN ('groq', 'openai', 'gemini', 'fallback')),
  model TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  error_code TEXT,
  latency_ms INT,
  prompt_tokens INT,
  completion_tokens INT,
  total_tokens INT,
  estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  superseded_by_log_id UUID REFERENCES social_llm_generation_logs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX social_llm_generation_logs_active_post_idx
  ON social_llm_generation_logs (post_id, task_type)
  WHERE superseded_by_log_id IS NULL;

CREATE TABLE social_sync_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition VARCHAR(50) NOT NULL,
  trigger_source TEXT NOT NULL CHECK (trigger_source IN ('cron', 'manual')),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  slots_created INT NOT NULL DEFAULT 0,
  posts_created INT NOT NULL DEFAULT 0,
  error_message TEXT,
  triggered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

ALTER PUBLICATION supabase_realtime ADD TABLE social_sync_runs;

ALTER TABLE social_planner_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_channel_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_campaign_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_style_examples ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_llm_generation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_sync_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Global admins manage social_planner_settings" ON social_planner_settings
  FOR ALL USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));

CREATE POLICY "Global admins manage social_channel_settings" ON social_channel_settings
  FOR ALL USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));

CREATE POLICY "Global admins manage social_media_assets" ON social_media_assets
  FOR ALL USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));

CREATE POLICY "Global admins manage social_campaign_slots" ON social_campaign_slots
  FOR ALL USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));

CREATE POLICY "Global admins manage social_posts" ON social_posts
  FOR ALL USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));

CREATE POLICY "Global admins manage social_style_examples" ON social_style_examples
  FOR ALL USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));

CREATE POLICY "Global admins manage social_llm_generation_logs" ON social_llm_generation_logs
  FOR ALL USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));

CREATE POLICY "Global admins manage social_sync_runs" ON social_sync_runs
  FOR ALL USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));
