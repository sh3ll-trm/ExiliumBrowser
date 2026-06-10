import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

function collectFiles(directory, pattern) {
  const files = [];
  for (const name of readdirSync(directory)) {
    const filePath = path.join(directory, name);
    const stats = statSync(filePath);
    if (stats.isDirectory()) files.push(...collectFiles(filePath, pattern));
    else if (pattern.test(filePath)) files.push(filePath);
  }
  return files;
}

function typescriptComments(filePath) {
  const text = readFileSync(filePath, "utf8");
  const kind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(
    filePath,
    text,
    ts.ScriptTarget.Latest,
    true,
    kind
  );
  const comments = new Set();
  const addRanges = (ranges) => {
    for (const range of ranges || []) {
      comments.add(text.slice(range.pos, range.end));
    }
  };
  const visit = (node) => {
    addRanges(ts.getLeadingCommentRanges(text, node.pos));
    addRanges(ts.getTrailingCommentRanges(text, node.end));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...comments];
}

const sourceFiles = [
  ...collectFiles("electron", /\.(?:ts|cts)$/),
  ...collectFiles("src", /\.tsx?$/),
  "vite.config.ts"
];
const commentFailures = sourceFiles.flatMap((filePath) =>
  typescriptComments(filePath).map((comment) => `${filePath}: ${comment}`)
);
for (const filePath of collectFiles("src", /\.css$/)) {
  if (/\/\*/.test(readFileSync(filePath, "utf8"))) {
    commentFailures.push(`${filePath}: CSS block comment`);
  }
}
assert.deepEqual(commentFailures, []);

const maps = [
  ...collectFiles("dist", /\.map$/),
  ...collectFiles("dist-electron", /\.map$/)
];
assert.deepEqual(maps, []);

assert.equal(existsSync("src/vite-env.d.ts"), false);
const html = readFileSync("dist/index.html", "utf8");
assert.doesNotMatch(html, /unsafe-inline/);
assert.doesNotMatch(html, /127\.0\.0\.1:5173|ws:\/\//);
assert.match(html, /Content-Security-Policy/);

console.log("Source and production asset policy tests passed.");
