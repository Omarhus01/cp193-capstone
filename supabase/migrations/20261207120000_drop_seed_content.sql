-- Removes the old one-request seed function (#70). It loaded all of content/ in one transaction,
-- which ran past the hosted database's statement timeout once the whole Quran was imported. The
-- seed now loads one surah per request through seed_surah_text, seed_shared_content,
-- seed_surah_content and seed_content_finish (20261127120000_seed_content_per_surah.sql, ADR 0027).
--
-- Nothing on main calls the old function any more: the seed script, the local database tests and
-- the end-to-end fixtures all use the per-surah functions. So the code on main keeps working.

drop function public.seed_content(jsonb);
