import Test from "node:test";
import Assert from "node:assert/strict";
import Process from "node:process";
import Fs from "node:fs";
import Os from "node:os";
import Path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = Path.dirname(Path.dirname(fileURLToPath(import.meta.url)));
const cliPath = Path.join(repoRoot, "cli.mjs");
const templateDir = Path.join(repoRoot, "template");

const makeProject = (t) => {
  const dir = Fs.mkdtempSync(Path.join(Os.tmpdir(), "spa-basement-test-"));
  t.after(() => Fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

const runCli = (cwd, args) =>
  spawnSync(Process.execPath, [cliPath, ...args], { cwd, encoding: "utf8" });

const readTemplate = (rel) => Fs.readFileSync(Path.join(templateDir, rel));
const readProject = (dir, rel) => Fs.readFileSync(Path.join(dir, rel), "utf8");

Test.test("cli: default path creates html/ from template, without m.js / favicon.ico", (t) => {
  const dir = makeProject(t);

  const result = runCli(dir, []);

  Assert.equal(result.status, 0, result.stderr);
  Assert.deepEqual(readProject(dir, "html/index.html"), readTemplate("index.html").toString("utf8"));
  Assert.deepEqual(
    readProject(dir, "html/_main/index.html"),
    readTemplate("_main/index.html").toString("utf8"),
  );
  Assert.equal(Fs.existsSync(Path.join(dir, "html/_main/m.js")), false);
  Assert.equal(Fs.existsSync(Path.join(dir, "html/favicon.ico")), false);
  Assert.equal(readProject(dir, ".gitignore"), "html/\n");
});

Test.test("cli: 'html/', 'html' and './html/' spellings behave the same", (t) => {
  for (const spelling of ["html/", "html", "./html/"]) {
    const dir = makeProject(t);
    const result = runCli(dir, [spelling]);
    Assert.equal(result.status, 0, `${spelling}: ${result.stderr}`);
    Assert.equal(Fs.existsSync(Path.join(dir, "html/_main/index.html")), true);
    Assert.equal(readProject(dir, ".gitignore"), "html/\n");
  }
});

Test.test("cli: nested path registers the full relative path in .gitignore", (t) => {
  const dir = makeProject(t);

  const result = runCli(dir, ["apps/web/html/"]);

  Assert.equal(result.status, 0, result.stderr);
  Assert.equal(Fs.existsSync(Path.join(dir, "apps/web/html/_main/index.html")), true);
  Assert.equal(readProject(dir, ".gitignore"), "apps/web/html/\n");
});

Test.test("cli: appends to an existing .gitignore that lacks a trailing newline", (t) => {
  const dir = makeProject(t);
  Fs.writeFileSync(Path.join(dir, ".gitignore"), "node_modules/");

  const result = runCli(dir, ["html/"]);

  Assert.equal(result.status, 0, result.stderr);
  Assert.equal(readProject(dir, ".gitignore"), "node_modules/\nhtml/\n");
});

Test.test("cli: re-running after removing the directory does not duplicate the .gitignore line", (t) => {
  const dir = makeProject(t);
  Assert.equal(runCli(dir, []).status, 0);
  Fs.rmSync(Path.join(dir, "html"), { recursive: true, force: true });

  const result = runCli(dir, []);

  Assert.equal(result.status, 0, result.stderr);
  Assert.equal(readProject(dir, ".gitignore"), "html/\n");
});

Test.test("cli: refuses to overwrite existing template files and writes nothing", (t) => {
  const dir = makeProject(t);
  Fs.mkdirSync(Path.join(dir, "html/_main"), { recursive: true });
  Fs.writeFileSync(Path.join(dir, "html/_main/index.html"), "sentinel\n");
  Fs.writeFileSync(Path.join(dir, ".gitignore"), "node_modules/\n");

  const result = runCli(dir, ["html/"]);

  Assert.notEqual(result.status, 0);
  Assert.equal(readProject(dir, "html/_main/index.html"), "sentinel\n");
  Assert.equal(Fs.existsSync(Path.join(dir, "html/index.html")), false);
  Assert.equal(readProject(dir, ".gitignore"), "node_modules/\n");
});

Test.test("cli: rejects a file target, an absolute path, '..' and '.' without writing", (t) => {
  const dir = makeProject(t);
  Fs.writeFileSync(Path.join(dir, "html"), "a file, not a directory\n");

  Assert.notEqual(runCli(dir, ["html/"]).status, 0);
  Assert.equal(readProject(dir, "html"), "a file, not a directory\n");

  for (const bad of [Path.join(dir, "elsewhere"), "../html", ".", "./"]) {
    const result = runCli(dir, [bad]);
    Assert.notEqual(result.status, 0, bad);
  }
  Assert.equal(Fs.existsSync(Path.join(dir, ".gitignore")), false);
  Assert.equal(Fs.existsSync(Path.join(dir, "index.html")), false);
});

Test.test("cli: existing directory with unrelated files is kept and the template is added", (t) => {
  const dir = makeProject(t);
  Fs.mkdirSync(Path.join(dir, "html"), { recursive: true });
  Fs.writeFileSync(Path.join(dir, "html/keep.txt"), "keep\n");

  const result = runCli(dir, []);

  Assert.equal(result.status, 0, result.stderr);
  Assert.equal(readProject(dir, "html/keep.txt"), "keep\n");
  Assert.equal(Fs.existsSync(Path.join(dir, "html/_main/index.html")), true);
  Assert.equal(readProject(dir, ".gitignore"), "html/\n");
});

Test.test("cli: pre-existing .gitignore spellings ('/html/', 'html') are not duplicated", (t) => {
  for (const existing of ["/html/\n", "html\n"]) {
    const dir = makeProject(t);
    Fs.writeFileSync(Path.join(dir, ".gitignore"), existing);

    const result = runCli(dir, []);

    Assert.equal(result.status, 0, `${existing}: ${result.stderr}`);
    Assert.equal(readProject(dir, ".gitignore"), existing);
  }
});

Test.test("cli: --help exits 0 without writing; too many / unknown args exit non-zero", (t) => {
  const dir = makeProject(t);

  const help = runCli(dir, ["--help"]);
  Assert.equal(help.status, 0, help.stderr);
  Assert.match(help.stdout, /usage:/);
  Assert.equal(Fs.existsSync(Path.join(dir, "html")), false);

  Assert.notEqual(runCli(dir, ["html/", "extra"]).status, 0);
  Assert.notEqual(runCli(dir, ["--nope"]).status, 0);
  Assert.equal(Fs.existsSync(Path.join(dir, "html")), false);
  Assert.equal(Fs.existsSync(Path.join(dir, ".gitignore")), false);
});
