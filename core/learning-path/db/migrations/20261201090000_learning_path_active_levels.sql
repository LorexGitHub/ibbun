-- Active Levels replace Tracks (docs/adr/0019-grammar-points-are-the-only-study-item.md).
-- "N5:grammar_point" becomes "N5"; every other Track key is dropped. A Learner left with no level gets N5.
ALTER TABLE learner_path RENAME COLUMN active_tracks TO active_levels;

UPDATE learner_path
SET active_levels = COALESCE(
  NULLIF(
    ARRAY(
      SELECT level
      FROM (SELECT DISTINCT split_part(key, ':', 1) AS level FROM unnest(learner_path.active_levels) AS key WHERE split_part(key, ':', 2) = 'grammar_point') AS grammar_levels
      WHERE level = ANY (ARRAY['N5', 'N4', 'N3', 'N2', 'N1', 'unlevelled'])
      ORDER BY array_position(ARRAY['N5', 'N4', 'N3', 'N2', 'N1', 'unlevelled'], level)
    ),
    '{}'
  ),
  ARRAY['N5']
);

COMMENT ON COLUMN learner_path.active_levels IS 'Level keys such as "N4" or "unlevelled", in level order.';
