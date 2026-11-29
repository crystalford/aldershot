/**
 * ONE COMPOSER, ONE ACTION.
 *
 * It had an Ask button and a Run it button side by side, which is asking
 * somebody to do the classifier's job before they are allowed to type. The
 * owner's own reading: "either I should request that, or use the search tool
 * in the footage." Searching a library is Footage → Find. The composer is
 * where you say what you want, and this decides what you meant.
 *
 * A regex, not a model call — src/intent.ts's own rule, because it is slower
 * and costs money to answer a question a regex usually gets right.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { asksAQuestion } from "../src/intent.ts";

const asks = (s: string) => assert.equal(asksAQuestion(s), true, `"${s}" should be a question`);
const does = (s: string) => assert.equal(asksAQuestion(s), false, `"${s}" should be an instruction`);

test("ACCEPTANCE: a question mark settles it", () => {
  asks("do i talk about the gym?");
  asks("anything about sleep?");
  asks("is there a bit where i change my mind?");
});

test("ACCEPTANCE: a question word opens a question", () => {
  asks("what do i have about orbital mechanics");
  asks("where do i talk about leaving");
  asks("why did i say that");
  asks("which videos mention the rent");
  asks("how long have i been filming this");
});

test("ACCEPTANCE: a polite imperative is an instruction, not a question", () => {
  /*
   * The classic false positive, and the way a great many people talk to
   * something that talks back. "Can you make it shorter" opens like a
   * question and is a thing to do.
   */
  does("can you make it shorter");
  does("could you cut the hedges");
  does("would you pull the best bits");
  does("please tighten this");
  does("Can you take out the ums");
});

test("an imperative is an instruction", () => {
  does("cut the hedges");
  does("make it half as long");
  does("keep only the good bits");
  does("find the bit about the gym");
  does("get");
  does("lead with the best line");
});

test("'how about' is a suggestion, not a question", () => {
  /* "How about we cut the hedges" is somebody proposing work. */
  does("how about we cut the hedges");
  does("how about starting on the launch");
});

test("asking about the library without a question word", () => {
  asks("do i have anything about mars");
  asks("did i ever say that out loud");
  asks("is there footage of the launch");
  asks("have i talked about this before");
});

test("ACCEPTANCE: when in doubt it runs", () => {
  /*
   * The opposite of src/classify.ts's rule, deliberately. Being answered
   * when you wanted work done is the exact frustration the two buttons
   * caused, and a pass is undoable — begin.ts hands the previous state back
   * so one undo puts it all back. A wrong answer costs a sentence; a wrong
   * refusal costs the feature.
   */
  does("the gym stuff");
  does("something about sleep maybe");
  does("tuesday");
  does("");
  does("   ");
});

test("a question word inside a sentence is not a question", () => {
  /* Only the opening counts: an instruction often contains one. */
  does("cut the part where i explain why i left");
  does("keep what i said about the rent");
});
