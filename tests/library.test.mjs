import Test from "node:test";
import Assert from "node:assert/strict";
import { removeInitialLoading } from "../index.mjs";

Test.test("library: removes the #spa-basement-initial-loading element via the given doc", () => {
  let removed = false;
  let askedId = null;
  const doc = {
    getElementById: (id) => {
      askedId = id;
      return { remove: () => { removed = true; } };
    },
  };

  removeInitialLoading(doc);

  Assert.equal(askedId, "spa-basement-initial-loading");
  Assert.equal(removed, true);
});

Test.test("library: does not throw for undefined doc or a missing element", () => {
  Assert.doesNotThrow(() => removeInitialLoading(undefined));
  Assert.doesNotThrow(() => removeInitialLoading({ getElementById: () => null }));
});
