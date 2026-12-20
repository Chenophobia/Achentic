import { strict as assert } from "node:assert";
import { test } from "node:test";
import { CdpSession } from "../../tools/verify/lib/cdp.mjs";
import { FlowFailure, expect, expectThat } from "../../tools/verify/lib/expect.mjs";

function fakeSession() {
  const session = new CdpSession("ws://fake");
  const sent = [];
  session.ws = {
    send: (json) => {
      const msg = JSON.parse(json);
      sent.push(msg);
      queueMicrotask(() => session._onMessage({ data: JSON.stringify({ id: msg.id, result: { result: { value: null } } }) }));
    },
  };
  return { session, sent };
}

test("evalExpr sends Runtime.evaluate with userGesture, so a click it drives can open a target=_blank tab", async () => {
  const { session, sent } = fakeSession();
  await session.evalExpr("1");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].method, "Runtime.evaluate");
  assert.equal(sent[0].params.userGesture, true, "without this, Chrome treats the click as script-initiated and can silently drop the popup");
});

test("expect stays silent when expected equals found", () => {
  assert.doesNotThrow(() => expect("the heading", "Overview", "Overview"));
});

test("expect throws a FlowFailure that names both expected and found", () => {
  let thrown;
  try {
    expect("the heading", "Overview", "Nope");
  } catch (error) {
    thrown = error;
  }
  assert.ok(thrown instanceof FlowFailure, "a FlowFailure should be thrown");
  assert.match(thrown.message, /Overview/, "the message should name what was expected");
  assert.match(thrown.message, /Nope/, "the message should name what was found");
});

test("expect names a numeric expected and found", () => {
  assert.throws(
    () => expect("the needs count", 3, 2),
    (error) => error instanceof FlowFailure && /3/.test(error.message) && /2/.test(error.message),
  );
});

test("expectThat stays silent when the condition holds", () => {
  assert.doesNotThrow(() => expectThat("the panel is visible", true, "it was hidden"));
});

test("expectThat throws a FlowFailure naming the found detail when the condition fails", () => {
  assert.throws(
    () => expectThat("the heading below the chrome", false, "heading top 100 < chrome bottom 140"),
    (error) => error instanceof FlowFailure && /heading top 100 < chrome bottom 140/.test(error.message),
  );
});
