-- Listening is gone (ADR 0019), so nothing reads or writes Exam Mode or slow audio (#374).

ALTER TABLE preferences DROP COLUMN exam_mode, DROP COLUMN slow_audio;
