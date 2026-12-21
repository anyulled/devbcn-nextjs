UPDATE social_style_examples
SET editorial_theme = 'community'
WHERE post_category = 'general'
  AND editorial_theme IS NULL;
