-- why: a deleted account takes its Reviews with it, so the log refuses changes but no longer deletes
DROP TRIGGER reviews_append_only ON reviews;
CREATE TRIGGER reviews_append_only BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION refuse_review_change();
