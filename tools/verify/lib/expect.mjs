// A tiny, pure assertion helper every flow uses to phrase its PASS/FAIL detail.
// No CDP, process or fs here on purpose: this is the one unit the ticket asks to
// be testable with no browser (done-check item 7).

export class FlowFailure extends Error {
  constructor(message) {
    super(message);
    this.name = "FlowFailure";
  }
}

export function expect(what, expected, found) {
  if (expected === found) return;
  throw new FlowFailure(`expected ${what} to be ${JSON.stringify(expected)}, found ${JSON.stringify(found)}`);
}

export function expectThat(what, ok, found) {
  if (ok) return;
  throw new FlowFailure(`expected ${what}, found ${found}`);
}
