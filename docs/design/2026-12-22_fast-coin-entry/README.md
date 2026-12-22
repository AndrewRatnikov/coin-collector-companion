# Fast coin entry: write-up

**Design only, not for merging.** Nothing in `apps/` or the database is changed.

- **Try it:** download [`prototype.html`](prototype.html) and open it in a browser. It counts your taps. On a wide screen, "Show phone size" switches to the phone layout, and "Fail saves" shows the error states.
- **See every screen:** [`screenshots/`](screenshots) or the [design canvas](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH) (private to its owner).
- **Full rules, wording and states:** [the brief](../2026-12-22_fast-coin-entry.md).

## Taps, today and new

| Task, on a phone from My sets | Today | New |
|---|---|---|
| Add one 1921-D Morgan dollar | 5 taps, 6 characters typed, 2 screens and a page flip | **2 taps**, 6 characters typed, 1 sheet |
| Add the next coin | About the same again | **1 tap** plus typing |
| Mark a coin owned on a set page | 1 tap, no undo | 1 tap, with undo |
| Add a 31-coin roll of wheat cents (12 dates) | About 57 taps, plus typing and page flips | **35 taps**, or fewer if you type the larger numbers |

How these were counted:

- **Today, one coin:** Catalog tab, search field, type "morgan", page 5 (95 Morgans, 20 per page, oldest first), the coin, "Mark as owned". Typing "1921 D" doesn't work today, because search matches names only.
- **Today, the roll:** counted from the code, not timed with people. 2 taps to reach the search; 3 per date for a single new coin (4 dates); 6 for a new date with several copies (3 dates); 5 for a date already owned (5 dates).
- **New:** counted by the prototype. One coin is "+" and "Add". The roll is "+", "A roll or pile", the coin type, one tap per coin, and "Save".

## Main decisions

1. **Adding saves straight away.** No form and no confirmation. "Undo" and "Add details" appear on the row afterwards, so grade, copies and notes can never block saving.
2. **The sheet stays open.** After an add, the search text is selected, so you can type the next coin immediately.
3. **Rolls add up and never overwrite.** "+3, have 1" means you will have 4. The whole roll is saved or none of it.
4. **The same grid works for state quarters.** When coins differ by design rather than date, each row is a design.
5. **Set pages keep today's taps,** as you chose: the check marks a coin owned and the card opens the coin page. New are the toast with "Undo" and "Add details", and long press for details.
6. **It's called "Quick add", not "Add coins".** Set pages already have an "Add coins" button that does something else: it adds coins to the set's list without marking them owned.

## What building it would need

New API endpoints: a search that understands year and mint mark, a list of coin types, and saving quantities for many coins at once. The app has none of these today. Making a retry safe after a lost connection might need a small database change.

## Open questions for you

1. **Long press:** keep it, or is "Add details" in the toast enough? It is hard to discover, and the design works without it.
2. **Recent sets** are remembered per device. Is that enough, or should they follow your account? That would need a database change.
3. **Popular coin types** for new users are Lincoln Wheat Cent, 50 State Quarters, Morgan Dollar and Jefferson Nickel. Are those the right four, given that the catalog also has Ukrainian coins?
