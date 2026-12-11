-- Sentence Audio has no consumer left (ADR 0020, #364): nothing writes or plays it.
ALTER TABLE sentence DROP COLUMN audio_key, DROP COLUMN audio_voice;
ALTER TABLE clip_voices_sentence DROP COLUMN audio_key;
