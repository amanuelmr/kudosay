-- Natural Amharic for the reference data seeded in 0010 and 0024.
-- Each row changes only while it still holds the original wording, so an
-- administrator's own text is never overwritten and re-running does nothing.

UPDATE category_criteria AS c
SET label_translations = jsonb_set(c.label_translations, '{am}', to_jsonb(v.new_am))
FROM (VALUES
    ('የምርት እውነተኛነት', 'ዕቃው ኦሪጅናል መሆኑ'),
    ('የሻጭ ታማኝነት', 'የሻጩ ታማኝነት'),
    ('ከሽያጭ በኋላ ድጋፍ', 'ከሽያጭ በኋላ የሚሰጥ አገልግሎት'),
    ('የጥገና ዘላቂነት', 'ጥገናው የሚቆይበት ጊዜ'),
    ('የሰራተኞች አያያዝ', 'የሠራተኞች መስተንግዶ'),
    ('የቀጠሮ አስተማማኝነት', 'ቀጠሮ አክባሪነት'),
    ('የሻጭ ግንኙነት', 'ከሻጩ ጋር መግባባት'),
    ('ተመላሽ ገንዘብ አያያዝ', 'ዕቃ ወይም ገንዘብ አመላለስ'),
    ('የሻጭ አስተማማኝነት', 'የሻጩ አስተማማኝነት'),
    ('የምናሌ ትክክለኛነት', 'ከምናሌው ጋር መመሳሰል'),
    ('ከማህበራዊ ሚዲያ ይዘት ጋር መመሳሰል', 'በማኅበራዊ ሚዲያ ከታየው ጋር መመሳሰል'),
    ('ንጽህና', 'ንጽሕና')
) AS v(old_am, new_am)
WHERE c.label_translations->>'am' = v.old_am;

UPDATE categories
SET name_translations = jsonb_set(name_translations, '{am}', to_jsonb('የውበት ሳሎን እና ፀጉር ቤት'::text))
WHERE code = 'beauty_salon' AND name_translations->>'am' = 'ውበት፣ ሳሎን እና ፀጉር አስተካካይ';

UPDATE areas
SET name_am = 'ኦልድ ኤርፖርት'
WHERE name_am = 'አሮጌው አውሮፕላን ማረፊያ';
