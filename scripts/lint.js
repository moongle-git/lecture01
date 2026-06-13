#!/usr/bin/env node
"use strict";
/* lint: 모든 JS 파일을 node --check 로 문법 검사 (의존성 없음) */
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const targets = ["app.js", "scripts/lint.js", "scripts/build-check.js", "scripts/test.js"];

let failed = false;
for (const rel of targets) {
  const fp = path.join(root, rel);
  if (!fs.existsSync(fp)) continue;
  try {
    execSync(`node --check "${fp}"`, { stdio: "pipe" });
    console.log(`  ✓ ${rel}`);
  } catch (e) {
    failed = true;
    const msg = e.stderr ? e.stderr.toString() : e.message;
    console.error(`  ✗ ${rel}\n${msg}`);
  }
}

if (failed) {
  console.error("lint 실패");
  process.exit(1);
}
console.log("lint 통과");
