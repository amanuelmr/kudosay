-- How people actually find a place: a landmark to head for, and the floor.
ALTER TABLE review_targets
    ADD COLUMN IF NOT EXISTS landmark text CHECK (char_length(landmark) <= 200),
    ADD COLUMN IF NOT EXISTS floor text CHECK (char_length(floor) <= 10);
