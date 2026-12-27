-- Weekly opening hours in Addis Ababa time:
-- {"mon": [["08:00","18:00"]], "sun": []}. [] is closed, a missing day unknown.
ALTER TABLE review_targets
    ADD COLUMN IF NOT EXISTS opening_hours jsonb;
