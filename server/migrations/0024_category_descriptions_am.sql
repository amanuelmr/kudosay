-- Amharic descriptions for the four launch categories (0010 seeded only
-- English). The category page shows description_translations[lang] when
-- present, so Amharic readers no longer get the English line.
--
-- Only fills a gap: a category whose English description has since been
-- edited, or that already has an Amharic description, is left alone, so
-- this never overwrites an administrator's text. Re-running changes
-- nothing. Working translations pending native-speaker review.

UPDATE categories AS c
SET description_translations = c.description_translations || jsonb_build_object('am', v.am)
FROM (VALUES
    ('electronics_repair', 'Electronics shops, phone sellers, and repair services',
     'የኤሌክትሮኒክስ ሱቆች፣ የስልክ ሻጮች እና የጥገና አገልግሎቶች'),
    ('beauty_salon', 'Salons, barbershops, and beauty services',
     'የውበት ሳሎኖች፣ ፀጉር ቤቶች እና የውበት አገልግሎቶች'),
    ('online_seller', 'Telegram, Instagram, TikTok and web shops plus delivery services',
     'የቴሌግራም፣ የኢንስታግራም፣ የቲክቶክ እና የድረ-ገጽ ሱቆች እንዲሁም የዴሊቨሪ አገልግሎቶች'),
    ('restaurant_cafe', 'Restaurants, cafés, and food spots',
     'ምግብ ቤቶች፣ ካፌዎች እና የምግብ ቦታዎች')
) AS v(code, en, am)
WHERE c.code = v.code
  AND c.description = v.en
  AND NOT (c.description_translations ? 'am');
