# Translation Quality Log

Nov 24, 2026 · @Omar Ibrahim

## Goal

The first draft of every Korean and English text should be good enough that testers only confirm it. Every tester note goes into this doc, becomes a rule or an example, and the next draft starts from it. This is the professor's Sprint 1 comment on question 3.

**How we measure it:** count the Korean corrections testers make per verse. Al-Fātiḥa and 4:34 went out before this log; every verse after goes out with it.

| Verse | Korean draft | Tester corrections | Notes |
| --- | --- | --- | --- |
| Al-Fātiḥa | First draft, before the rewrite | First tester rated it 1 out of 5 | Followed English structure and word choice |
| Al-Fātiḥa | Second draft, natural Korean | Next 3 testers rated it 4 out of 5 | Rewritten from meaning |
| 4:34 | Draft 8 | 때리다 flagged by 3 of 4 | See feedback log |
| Al-Baqara 2:1–5 | Draft 2, published Dec 7 | Not tested yet | AI review run before publishing; Korean readers test it on the live site |

## Content rules (approved Nov 26)

Every draft, English and Korean, follows these rules, and the review prompt checks against them.

**What an explanation does**

1. Explain, don't translate or transliterate. Unpack what the Arabic words carry, even when one Arabic sentence takes a paragraph.
2. Write at full length, never cut down to fit a format.
3. Give the historical and cultural context: when and where the verse came down, how people lived, what it changed, so the reader sees its framework for its time and for ours.
4. When a reading is disputed, include it with the scholars' response, for honesty.

**Layout of each surah**

1. Surah brief at the top, or a verse brief for a single verse. Next to it, the surah's names: why it carries its name, its other names, and the report or tafsir passage for each, with weak reports marked.
2. Each reading section: the Arabic verses, then Meaning, Background, Related verses.
3. Word meanings appear only in the word popover. "Elsewhere" meanings only for words a reader could misread or that mean something different in another verse.
4. Q&A: as many questions as the verse raises, no fixed count or structure, answers at full length.
5. Debates go in the Q\&A; Background stays history and context.
6. Pronunciation of every verse in Latin and Hangul, following the Arabic as revealed. A word quoted on its own in the text keeps its dictionary form: no case ending, and 알 written apart. The verse line shows the same word joined to its neighbours, as recited. Both are correct. Spelling (doubled letters, long vowels, final consonants) follows the verse line.
7. A glossary table of new Islamic terms for the Korean Muslim reviewers.
8. Groups of surahs get an introduction where the scholars name them, such as the Mufaṣṣal: why it carries the name and what sets it apart.

**Sources**

1. Every point cites a passage.
2. Each point cites only the books that discuss it.
3. Classical books: store the quoted Arabic. Modern works (Ibn ʿĀshūr, al-Shinqīṭī, al-Manār): short quotes and a summary only.
4. Leave harsh or extreme tafsir lines out, with no note about the omission.
5. Every citation is checked on Shamela before the English is approved.
6. Editions: use both. Text and page come from the same edition, and the source chip names it. Where editions agree, cite either; where they differ, bring both. All sources are listed for readers at the end.
7. Say when a report lacks a full chain.

**Terms, in both languages**

1. الله is always Allah / 알라. Never "God", never 하나님.
2. Words like رب that refer to Allah without being His name are translated by meaning (Lord).
3. ﷺ after every mention of the Prophet.
4. Arabic terms with no equivalent stay as the word in Latin or Hangul and are explained the first time (qawwām / 깟왐).
5. Korean uses glossary terms only. A new term goes to the Korean Muslim reviewers.

**Korean style**

1. Write from the meaning, not from the English sentence.
2. Verb last: subject, object, verb.
3. 합니다체 for all explanations.
4. No translationese: '필요로 하다', '으로부터', or '의' where Korean drops it (교수와의 대화 becomes 교수와 대화). Source: 국립국어원 papers on translationese.
5. 알 + name without sound change: 알까시미, 알꾸르뚜비, 알라지.
6. Honorific forms for Allah and the Prophet: 알라께서, 예언자 ﷺ께서, -하십니다.

**Who does what**

1. Order: sources, English draft, Omar's check against the Arabic, Korean draft, AI review in chat, Korean readers, then publish with the "Korean translation under review" note.
2. Claude drafts from the passages; Omar approves every draft. Claude Code never writes explanations or translations; it copies approved text into the site.
3. Korean Muslim reviewers approve the glossary and the Hangul pronunciation.
4. Before testers see a Korean draft, the review checks it against the feedback log, the context words and the reference translations.

**Glossary so far** (al-Fātiḥa terms live in `al-fatiha.md`; these came with 4:34 and al-Baqara 2:1–5)

| Arabic | English | Korean | Reviewer status |
| --- | --- | --- | --- |
| قوّام | qawwām | 깟왐 | waiting |
| قانتات | qānitāt | 까니타트 | waiting |
| نشوز | nushūz | 누슈즈 | waiting |
| مهر | dowry | 마흐르 (or 혼인 선물?) | waiting |
| سواك | siwāk | 시왁 | waiting |
| المهاجرون / الأنصار | Muhājirūn / Anṣār | 무하지룬 / 안사르 | waiting |
| الهجرة | Hijra | 히즈라 | waiting |
| التابعون | the Successors | 타비운 | waiting |
| الشريعة | Sharia | 샤리아 | waiting |
| تفسير | tafsir | 타프시르 | waiting |
| خطبة الوداع | Farewell Sermon | 고별 설교 | waiting |
| رسول الله | Messenger of Allah | 알라의 사도 | waiting |
| تقوى / المتقون | taqwā / the muttaqīn | 타끄와 / 무따끼인 | waiting |
| الغيب | the unseen | 보이지 않는 것 (알가이브) | waiting |
| إقامة الصلاة | establishing the prayer | 예배를 세우다 | waiting |
| الزكاة | zakāh | 자카트 | waiting |
| الآخرة | the Hereafter | 내세 | waiting |
| الفلاح | success (falāḥ) | 성공 (팔라흐) | waiting |
| أهل الكتاب | the People of the Book | 성서의 백성 | waiting |
| التوراة / الإنجيل / الزبور | the Torah / the Gospel / the Psalms | 토라 / 복음서 / 시편 (or 타우라 / 인질 / 자부르?) | waiting |
| الصحابة | the Companions | 사하바 | waiting |
| رب | Lord | 랍브 (as in al-Fātiḥa) | waiting |
| القدر | the decree | 알라께서 정하신 운명 (까다르) | waiting |
| الجمرة | the Jamra | 자므라 | waiting |
| حجة الوداع | the Farewell Pilgrimage | 고별 순례 | waiting |
| آية الكرسي | the Verse of the Throne | 옥좌의 절 (or 아야툴 쿠르시?) | waiting |
| الشيطان | Satan | 사탄 (or 샤이탄?) | waiting |
| يوم القيامة | the Day of Resurrection | 부활의 날 | waiting |
| الجنة / النار | Paradise / the Fire | 천국 / 지옥 | waiting |

## Korean feedback log

One row per tester note on wording. This is the record of which translation readers found better, and the review prompt reads every row. Add rows after each round of testing; a Korean Muslim reviewer closes each row.

| Date | Verse | Arabic | Our Korean | Tester suggestion | Testers | Why | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nov 2026 | Al-Fātiḥa, all | whole text | First draft | Rewrite in natural Korean order and wording | 1 | Read like English sentences | Done: second draft |
| Nov 2026 | 4:34 | واضربوهنّ | 때리다 | 가볍게 치다 | 3 of 4 | Too strong for a strike that may not injure | Change to 가벼게 치다 (Omar, Nov 28) |
| Nov 2026 | check the form | عبد | 종 | 섬기는 자 | 1 | 종 reads as slave | Change to 알라를 섬기고 경배하는 자 (Omar, Nov 28) |
| Nov 2026 | Al-Fātiḥa, 4:34 | word pronunciation | Word Hangul differs from verse Hangul | Match the verse pronunciation | check the form | Confusing to read both | Decided Dec 7: five spellings follow the verse line (깟왐, 릴라히, 마알리크 / 말리크, 시라딸, 알함드); a word quoted on its own keeps its dictionary form |

## Context words

Arabic words whose meaning depends on what surrounds them. The professor's example is عبد: servant or slave, two words with different weight. Each entry tells the reviewer which clue in the verse picks which meaning. Add a word every time a verse or a tester raises one.

**ضرب** (from the approved 4:34 content, al-Rāghib 505)

| Meaning | Clue in the verse | Example |
| --- | --- | --- |
| To strike | Falls directly on a person or thing | 4:34, 7:160, 2:73 |
| To travel | With في الأرض | 4:101, 2:273 |
| To set forth an example | With مثلا | 39:29 |
| To open a path | With طريقا | 20:77 |
| To be covered by | With عليهم | 3:112 |
| To seal, put to sleep | With على آذانهم | 18:11 |
| To set up a barrier | With بين | 57:13 |
| To turn away from | With عن | 43:5 |

**عبد** (to fill from al-Rāghib and the reference translations)

| Meaning | Clue in the verse | English | Korean | Example |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |
|  |  |  |  |  |

**هدى** (from the approved al-Baqara 2:1–5 content, Ibn ʿUthaymīn 1/29). Korean: 인도 in every case; the explanation says which kind.

| Meaning | Clue in the verse | Example |
| --- | --- | --- |
| Showing the way, for everyone | Addressed to all people: للناس | 2:185 |
| Showing the way, then refused | Followed by their choice: فاستحبوا العمى | 41:17 |
| Being enabled to follow the way | Tied to a quality the receiver has: للمتقين | 2:2 |

**ذلك** (Ibn ʿUthaymīn 1/25, Ibn Kathīr 1/162). Korean: 저 경전, keeping the distance the explanation talks about; both Korean reference translations write 이 성서.

| Meaning | Clue in the verse | Example |
| --- | --- | --- |
| Something far away | Points at something absent or distant | usual use |
| High rank | Points at something present and exalted | 2:2, ذلك الكتاب |
| "This" | Arabs used ذلك and هذا in each other's place | 2:2, per Ibn Kathīr |

**صلاة** (Ibn Kathīr 1/169, al-Qāsimī 1/244). Korean: 예배; 간구 for the root sense.

| Meaning | Clue in the verse | Example |
| --- | --- | --- |
| The prayer of standing, bowing and prostration | With يقيمون or أقيموا | 2:3 |
| Supplication | The word's root sense in Arabic | origin of the word |

**فلح** (Ibn ʿUthaymīn 1/32, al-Jazāʾirī 1/21). Korean: 성공한 이들; 팔라흐 for the word.

| Meaning | Clue in the verse | Example |
| --- | --- | --- |
| Success: gaining what one seeks, saved from what one fears | Describes people: المفلحون | 2:5 |
| Splitting the earth; a farmer (fallāḥ) | Of land and farming | the root's sense |

- [ ] Fill عبد from al-Rāghib with its Shamela link
- [ ] Add each new verse's context words before its Korean draft

## Reference translations

For each new verse, copy how these translations render it into the verse's row below. The review prompt sees the range and flags a draft that falls outside it without a reason.

| Translation | Language | Use |
| --- | --- | --- |
| Saheeh International | English | Close to the Arabic wording |
| Abdel Haleem | English | Natural modern English |
| The Clear Quran (Mustafa Khattab) | English | Plain English for new readers |
| [Hamid Choi, QuranEnc](https://quranenc.com/en/browse/korean_hamid/97) | Korean | Comparison only: it uses 하나님 for الله |
| [Rowwad Translation Center, QuranEnc](https://old.quranenc.com/en/browse/korean_rwwad/2-1) | Korean | Newer Korean, still in progress |

**Per verse**

| Verse | Word or phrase | Saheeh | Abdel Haleem | Clear Quran | Hamid Choi | Rowwad |
| --- | --- | --- | --- | --- | --- | --- |
| 4:34 | واضربوهنّ |  |  |  |  |  |
| 2:2 | ذلك الكتاب |  |  |  | 이 성서 | 이 성서 |
| 2:2 | هدى للمتقين |  |  |  | 하나님을 공경하는 자들의 이정표 | (하나님을) 경외하는 자들을 위한 길잡이 |
| 2:3 | يؤمنون بالغيب |  |  |  | 보이지 않는 하나님의 영역을 믿고 | 보이지 않는 것을 믿고 |
| 2:3 | يقيمون الصلاة |  |  |  | 예배를 드리며 | 성실히 예배를 드리며 |
| 2:3 | ومما رزقناهم ينفقون |  |  |  | 그들에게 베풀어 준 양식을 선용하는 | 내가 그들에게 제공한 양식으로 베푸노라 |
| 2:4 | وبالآخرة هم يوقنون |  |  |  | 내세를 믿는 | 내세에 관하여 그들은 굳건히 믿노라 |
| 2:5 | المفلحون |  |  |  | 영화를 누릴 사람들 | 성공한 자들 |

## Review prompt

Run every new Korean draft through this before testers see it. It returns flags only; you accept or reject each one. First test: run it on the 4:34 Korean and see whether it catches 때리다 and 종 on its own.

```
You review a Korean explanation of a Quran verse. Do not rewrite the text. Return a list of flags only.

Inputs:
1. The Arabic verse, with the two verses before and after it.
2. The approved English explanation.
3. The Korean draft.
4. Terminology rules, Korean style rules and glossary (pasted from the Translation Quality Log).
5. The Korean feedback log: past tester notes and decisions.
6. Context words for this verse.
7. Reference translations for this verse.

For each problem, give:
- the Korean sentence
- the problem: wrong meaning for the context, word weight (too strong or too weak), translationese, word order, register, glossary term not used, banned term (하나님, "God" for الله)
- the rule or log row it breaks
- one or two Korean options, marked as options

Word weight means how a Korean reader hears the word today, even when it matches the English: whether it sounds like a slave, a beating, a punishment or a lower rank. Check every word for a person's standing (servant, slave, obey) or for force (strike, hit) this way. If such a word has no entry in the context words, flag it so one is added.
Also flag any Korean that says something the English does not say.
If nothing breaks a rule, say so. Do not invent problems.
```

- [x] Test on 4:34 Korean; note what it caught and missed in the feedback log
- [x] Adjust the prompt from that test, then use it on every new verse

**Test on 4:34 (Nov 28).** A separate reviewer ran the prompt on the 4:34 Korean without the tester notes on 때리다 and 종. It returned 25 flags.

- **때리다: half caught.** It flagged 매 ("rod, punishment") as too strong and offered 가볍게 치는 것, the testers' own suggestion, but it accepted 때리다 itself.
- **종: missed.** 알라의 여종들 was not flagged. The context words have no entry for عبد yet, so the prompt had nothing to check it against.
- **Fix made:** the prompt now defines word weight as how a Korean reader hears a word today, and checks every word for a person's standing or for force; a word with no context-word entry gets flagged. The عبد entry still needs filling from al-Rāghib.

## Keeping tester effort small

The AI review catches the rule-breaking problems, so testers only spend time on what needs a Korean ear.

- **Choose, don't write.** Show two versions of a sentence and ask which reads more naturally. One tap, with an optional "why".
- **Only the flagged sentences.** Testers see the sentences the review was unsure about, not the whole page.
- **Returning testers see only what changed** since their last round.
- **Reviewers get terms, not pages.** Korean Muslim reviewers approve glossary rows and log rows, a few minutes each.
- **Short form per verse:** 3 questions at most, plus the A/B choices.

## Improvements to try next

Add to this list as we learn; move an item to the Sprint plan when we pick it up.

- [ ] Rejected terms from the feedback log become a check in content validation, so a term testers rejected can't come back by accident
- [ ] A "suggest a better word" button on each Korean sentence of the surah page, so feedback arrives with the sentence attached
- [ ] Run the same review on the English drafts
- [ ] Approved Korean example paragraphs from reviewers, added to the prompt
- [ ] Word pronunciation generated from the same source as verse pronunciation
- [ ] Use the corrections-per-verse table in the Sprint 2 report
