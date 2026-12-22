# A browser check cannot pass by comparing against a measurement that never arrived

Short name: No empty measurements
In one sentence: A browser test can no longer pass without having measured anything, because the helper now refuses a page object instead of handing back an empty one.
Version: fix

## Goal
A browser check asks the page for a value and compares it. When the value is one of the page's own objects, such as the rectangle of an element, it arrives empty and without an error. Every comparison of a number with a field of an empty object is false, so a test of the form "fail if it reaches past the edge" can never fail. On 2026-12-22 two tickets of another app passed their size and position tests this way without having measured anything. After this ticket the helper refuses such a value and says what to return instead, in this project's own check and in both example apps, which is where a new app's check is copied from.

## Done-check (must be able to pass or fail)
1. In this project's check, asking the page helper for a value that is, or holds at any depth inside an object or a list, an element's rectangle, an element, a Map, a Set or a computed style ends with an error. The error names the kind of object, where in the value it sits, and what to return instead: its numbers, or for a rectangle its `toJSON()`. This is proved in a real browser by the check itself: one flow, or one step of an existing flow, asks for each of the five and expects the error. It fails against the helper as it was on 2026-12-22.
2. The same flow shows what still crosses unchanged: a number, a text, true and false, null, a list and a plain object of those, a rectangle's `toJSON()`, and an expression that gives no value at all, such as a click.
3. An expression that gives a promise is judged by what the promise gives.
4. Every flow that passed before passes again, and no assertion was changed to make it pass.
5. Both example apps' copies of the helper refuse the same values with the same words. A test in the gates fails when one of the three copies lacks the guard, or words it differently from the other two.
6. The page that explains how a project declares its check says, in two sentences at most, that a check measures inside the page and returns numbers, and that the helper refuses the page's own objects.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The check's output for the new flow, and the same flow failing against the helper as it was before.

## Known
- A probe on 2026-12-22 with this project's helper and a real browser: a rectangle inside an object arrived as `{"rect":{},"n":1}`, a list of rectangles as `[{}]`, an element, a Map and a Set each as `{}`, and a computed style as a numbered list of property names. A rectangle's `toJSON()` arrived whole. With the empty rectangle, `rect.height < 120`, `rect.bottom > 5` and `rect.width >= 44` were all false.
- This project's own flows do not have the fault. All 27 places that take a rectangle compare it inside the page and return numbers, true or false, or text. A run of all 43 flows with a helper that wrote down every empty object coming back wrote down nothing.
- The helper exists three times with the same lines: in this project's check and in each of the two example apps. The other app's copy came from an example.
- Left as they are, on purpose: a field that is `undefined` does not arrive, which reads as `undefined` on the other side as it always did, and `NaN` arrives as null. If a flow turns out to depend on either, say so in the report and leave it.
- You cannot start a browser where you build, and the gate tests cannot either. Have the check run on request while you build, as your instructions say, to see the new flow pass and to see it fail against the old helper, before you commit.
- ACH-28 and ACH-29 change the same file of flows while this is built. Keep what you add there small and in one place, so the branches come together without a conflict.
- This project's check does not run the two example apps' own checks. Say in the report that they were not run. They are run by hand after the merge.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-42`. Do not push.
