-- "Iš Lietuvos kūrėjų" claimed the products were made by Lithuanian makers.
-- Several partners resell foreign brands (My Name Is Leo: Maileg; Le kuku:
-- Djeco, Little Dutch; IQ Žaislai: Lulilo), so the true, shared fact is that
-- they are small Lithuanian SHOPS. The curator brief no longer asks for
-- "made in Lithuania" either, so its reasons don't invent it.
update public.gift_personas
   set label_lt = 'Iš Lietuvos parduotuvių',
       label_en = 'From Lithuanian shops',
       description = 'Anyone who would enjoy a gift from a small Lithuanian shop: ceramics, candles, natural cosmetics, wooden and educational toys, cosy home things. Favour items that feel personal and well chosen over generic mass-market goods. Never claim an item is handmade or made in Lithuania unless its name says so.',
       examples = array['Keraminis puodelis', 'Sojų vaško žvakė', 'Medinis lavinamasis žaislas', 'Lininis rankšluostis', 'Natūralios kosmetikos rinkinys']
 where slug = 'lietuviu-kurejai';
