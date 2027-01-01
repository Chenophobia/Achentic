# The first list of one example project

The demo project of the tests (a made-up Japanese learning app). The feature lines were written by a Claude
helper from the ticket titles alone, then put through the real command with a stand-in for the agent program.

```
$ features --draft
# The first list of features. While this file is named features-draft.md it is a draft, and nothing uses it.
# One feature on each line: - Name (TN-1, TN-4). No ids means it was there before any ticket.
# To accept a draft, correct the names, add or delete lines, then run: orchestrator.mjs features --accept --repo <checkout>

- Kana drill (LJA-1)
- Review queue (LJA-2)
- Card editor (LJA-3)
- Daily goal (LJA-4)
- Daily streak stats (LJA-5)
- Keyboard shortcuts (LJA-6)
- Deck import from Anki (LJA-7)
- Kanji stroke order view (LJA-8)
- Furigana toggle (LJA-9)
- Dark mode (LJA-10)
- Audio for vocabulary cards (LJA-11)
- Search across decks (LJA-14)
- Export deck as PDF (LJA-15)
- Offline review mode (LJA-16)

$ features --accept
accepted: <data>/learn-japanese/features.md
$ features
Kana drill: live since 1.2.0 · 1 of 1 finished · LJA-1
Review queue: being built · 0 of 1 finished · LJA-2
Card editor: live since 1.2.0 · 1 of 1 finished · LJA-3
Daily goal: live since 1.2.0 · 1 of 1 finished · LJA-4
Daily streak stats: being built · 0 of 1 finished · LJA-5
Keyboard shortcuts: on the test copy · 1 of 1 finished · LJA-6
Deck import from Anki: planned · 0 of 1 finished · LJA-7
Kanji stroke order view: planned · 0 of 1 finished · LJA-8
Furigana toggle: planned · 0 of 1 finished · LJA-9
Dark mode: planned · 0 of 1 finished · LJA-10
Audio for vocabulary cards: planned · 0 of 1 finished · LJA-11
Search across decks: planned · 0 of 1 finished · LJA-14
Export deck as PDF: on the test copy · 1 of 1 finished · LJA-15
Offline review mode: live since 1.2.0 · 1 of 1 finished · LJA-16
```
