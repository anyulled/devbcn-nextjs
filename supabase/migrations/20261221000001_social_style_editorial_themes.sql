ALTER TABLE social_style_examples
  ADD COLUMN editorial_theme TEXT CHECK (
    editorial_theme IS NULL OR editorial_theme IN ('community', 'features', 'talk_quality', 'attendee_benefits', 'devbcn_difference')
  );

CREATE INDEX social_style_examples_theme_idx
  ON social_style_examples (post_category, editorial_theme, created_at DESC);
