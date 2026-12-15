import Test from "node:test";
import Assert from "node:assert/strict";
import Fs from "node:fs";
import Path from "node:path";
import { fileURLToPath } from "node:url";
import { removeInitialLoading } from "../index.mjs";

const templatePath = Path.join(
  Path.dirname(Path.dirname(fileURLToPath(import.meta.url))),
  "template/_main/index.html",
);
const template = Fs.readFileSync(templatePath, "utf8");

Test.test("template: loading id matches the id removeInitialLoading asks for, with role=status", () => {
  const match = template.match(/<div id="([^"]+)"/);
  Assert.ok(match, "template must contain a loading div with an id");
  Assert.match(template, /<div id="[^"]+" role="status">/, "loading div must carry role=status");

  let askedId = null;
  removeInitialLoading({
    getElementById: (id) => {
      askedId = id;
      return { remove: () => {} };
    },
  });

  Assert.equal(askedId, match[1]);
});

Test.test("template: contains no HTML comments, since it is shipped as-is in the final output", () => {
  Assert.equal(template.includes("<!--"), false, "template must not contain HTML comments");
});

Test.test("template: </head> occurs exactly once, as the anchor for downstream static-tag injection", () => {
  Assert.equal(template.split("</head>").length - 1, 1, "template must contain exactly one </head>");
});

Test.test("template: loading animation references a defined @keyframes and the m.js contract remains", () => {
  const animation = template.match(/animation:\s*([A-Za-z0-9_-]+)\s+2s\s+infinite/);
  Assert.ok(animation, "loading span must reference an animation");
  Assert.ok(template.includes(`@keyframes ${animation[1]} {`), "referenced @keyframes must be defined");
  Assert.ok(template.includes('<script src="./m.js" type="module"></script>'));
});
