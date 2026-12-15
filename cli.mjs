#!/usr/bin/env node
import Process from "node:process";
import Fs from "node:fs";
import Path from "node:path";
import { fileURLToPath } from "node:url";

const usage = `usage: npx @tir.jp/spa-basement [path]
       npx spa-basement [path]

  Copy the SPA basement template into [path] (default: html/) and
  register [path] in the current directory's .gitignore.
  [path] must be a relative path. Re-running into a directory that
  already contains template files fails without overwriting anything;
  remove the directory first to reset it.`;

const normalizeTarget = (targetArg) => {
  if (Path.isAbsolute(targetArg)) {
    throw new Error(`target path must be relative: ${targetArg}`);
  }
  const segments = targetArg.split(/[\\/]+/).filter((s) => s !== "" && s !== ".");
  if (segments.includes("..")) {
    throw new Error(`target path must not contain '..': ${targetArg}`);
  }
  if (segments.length === 0) {
    throw new Error(`target path must not be the current directory: ${targetArg}`);
  }
  return segments.join("/");
};

const normalizeGitignoreLine = (line) => {
  let s = line.trim();
  while (s.startsWith("./")) s = s.slice(2);
  while (s.startsWith("/")) s = s.slice(1);
  while (s.endsWith("/")) s = s.slice(0, -1);
  return s;
};

// template ツリーを走査して相対パスの一覧(ディレクトリとファイル)を返す。
const collectTemplate = (templateDir) => {
  const dirs = [];
  const files = [];
  const visit = (relDir) => {
    const absDir = relDir ? Path.join(templateDir, relDir) : templateDir;
    const entries = Fs.readdirSync(absDir, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const rel = relDir ? Path.join(relDir, entry.name) : entry.name;
      if (entry.isDirectory()) {
        dirs.push(rel);
        visit(rel);
      } else {
        files.push(rel);
      }
    }
  };
  visit("");
  return { dirs, files };
};

const main = () => {
  const args = Process.argv.slice(2);

  if (args.length === 1 && (args[0] === "-h" || args[0] === "--help")) {
    console.log(usage);
    return;
  }
  if (args.length > 1 || (args.length === 1 && args[0].startsWith("-"))) {
    console.error(usage);
    Process.exit(1);
  }

  const cwd = Process.cwd();
  const targetArg = args[0] ?? "html/";
  const normalized = normalizeTarget(targetArg);
  const targetDir = Path.join(cwd, ...normalized.split("/"));

  const packageDir = Path.dirname(fileURLToPath(import.meta.url));
  const templateDir = Path.join(packageDir, "template");
  if (!Fs.existsSync(templateDir)) {
    throw new Error(`template directory not found: ${templateDir}`);
  }
  const { dirs, files } = collectTemplate(templateDir);

  // 事前チェック: ここでは一切書き込まない。
  if (Fs.existsSync(targetDir) && !Fs.statSync(targetDir).isDirectory()) {
    throw new Error(`target path exists and is not a directory: ${normalized}/`);
  }
  for (const rel of files) {
    const dest = Path.join(targetDir, rel);
    if (Fs.existsSync(dest)) {
      throw new Error(
        `destination already exists: ${Path.join(normalized, rel)} ` +
        `(remove ${normalized}/ and re-run to reset)`,
      );
    }
  }
  const gitignorePath = Path.join(cwd, ".gitignore");
  const gitignoreBefore = Fs.existsSync(gitignorePath)
    ? Fs.readFileSync(gitignorePath, "utf8")
    : "";
  const alreadyIgnored = gitignoreBefore
    .split("\n")
    .some((line) => normalizeGitignoreLine(line) === normalized);
  let gitignoreAfter = null;
  if (!alreadyIgnored) {
    const prefix = gitignoreBefore !== "" && !gitignoreBefore.endsWith("\n") ? "\n" : "";
    gitignoreAfter = `${gitignoreBefore}${prefix}${normalized}/\n`;
  }

  // 書き込み: テンプレートのコピー、続いて .gitignore の登録。
  Fs.mkdirSync(targetDir, { recursive: true });
  for (const rel of dirs) {
    Fs.mkdirSync(Path.join(targetDir, rel), { recursive: true });
  }
  for (const rel of files) {
    Fs.copyFileSync(Path.join(templateDir, rel), Path.join(targetDir, rel));
  }
  if (gitignoreAfter !== null) {
    Fs.writeFileSync(gitignorePath, gitignoreAfter, "utf8");
  }

  console.log(
    `spa-basement: created '${normalized}/' from template` +
    (alreadyIgnored ? ` ('${normalized}/' was already in .gitignore).` : ` and registered '${normalized}/' in .gitignore.`),
  );
  console.log(`Next: build your app so that '${normalized}/_main/m.js' exists before serving.`);
};

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  Process.exit(1);
}
