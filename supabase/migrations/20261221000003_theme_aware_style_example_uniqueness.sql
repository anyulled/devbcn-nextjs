DROP INDEX IF EXISTS social_style_examples_external_idx;

CREATE UNIQUE INDEX social_style_examples_external_idx
  ON social_style_examples (network, post_category, COALESCE(editorial_theme, ''), external_id)
  WHERE external_id IS NOT NULL;
