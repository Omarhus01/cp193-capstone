# 0034. Recitation streamed from EveryAyah, four murattal reciters

- Status: Accepted
- Date: 2026-12-08
- Issue: #24

## Context

Each block of the surah page had a disabled "Listen" button. Readers who don't read Arabic need to hear how each verse sounds. The audio needs a source, a way to reach the reader, and a choice of reciters.

## Decision

- **Source: EveryAyah.** One MP3 per verse at `https://everyayah.com/data/<folder>/SSSVVV.mp3` (surah and verse as three digits). It needs no key or account, the per-verse files have a fixed address pattern, and many Quran sites and apps use it. One file per verse lets the page play a section verse by verse and mark the verse being recited.
- **Streamed, not stored.** The browser's own `<audio>` element plays the files straight from EveryAyah. No audio goes into the repository or onto Vercel, and no new dependency is needed. Listen calls `play()` inside the tap itself, so phones allow it.
- **Murattal only.** Murattal is the steady, measured style that a learner can follow verse by verse. Mujawwad is slower and more ornamented, made for listening more than learning.
- **Arabic only.** The recitation is the Quran itself, so `/en` and `/ko` play the same audio. A translation read aloud would be a different thing, and the page already explains each verse in the reader's language.
- **Four reciters, Husary by default:** Mahmoud Khalil al-Husary, Mishary Rashid Alafasy, Abdul Basit Abdul Samad and Muhammad Siddiq al-Minshawi. All four are widely known, each has a full murattal set on EveryAyah, and four keep the picker short. Husary is the default because his clear, unhurried recitation with careful tajwid is the one most often used for teaching.
- **The choice is a reading preference.** It is kept in the `qe-reciter` cookie like the other toggles ([0014](0014-page-layout-preferences-and-caching.md)), so the server renders it. An unknown value falls back to Husary. Changing it stops what is playing.
- **The page credits the recitation:** "Recitation: <name> (EveryAyah)", with a link to everyayah.com.

The reciters, the address of a verse's file and the play order are pure logic in `lib/services/reading/recitation.ts`. The one player for the page is `components/surah/RecitationPlayer.tsx`.

## Alternatives

- **Host the files ourselves (Supabase storage or the repository):** a full set of verse files for one reciter runs to gigabytes, far beyond the free storage, for no gain to the reader.
- **Quran.com's audio API:** needs an API client and response handling for the same files EveryAyah serves at fixed addresses.
- **An audio library (Howler and the like):** the browser's audio element already does what is needed.
- **One file per surah, seeking to each verse:** needs timing files to find the verses, and a whole surah downloads to hear one section.

## Consequences

- The recitation depends on EveryAyah being up. If a file fails to load, the block says "Audio couldn't load. Try again." and its button resets.
- EveryAyah's site states no license or terms for the files, and nothing about linking to them from another site. The page names the reciter and EveryAyah. The owner should ask EveryAyah (through the contact link on everyayah.com) before the site is opened beyond user testing.
- The browser tests never reach EveryAyah: they answer its requests with silence made inside the test.
- Surahs other than Al-Fatiha and At-Tawba begin with the basmala, which EveryAyah files separately. It is not played before a surah's first verse yet.
