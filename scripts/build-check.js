#!/usr/bin/env node
"use strict";
/* build: 정적 사이트라 번들이 없으므로, 산출물 무결성을 검증한다.
   - 필수 파일 존재
   - index.html 이 style.css / app.js 를 올바르게 링크하는지 */
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const required = ["index.html", "style.css", "app.js"];

const errors = [];

for (const f of required) {
  if (!fs.existsSync(path.join(root, f))) {
    errors.push(`필수 파일 누락: ${f}`);
  }
}

if (!errors.length) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  if (!/href=["']style\.css["']/.test(html)) errors.push("index.html 에 style.css 링크 없음");
  if (!/src=["']app\.js["']/.test(html)) errors.push("index.html 에 app.js 링크 없음");
}

if (errors.length) {
  errors.forEach((e) => console.error(`  ✗ ${e}`));
  console.error("build 실패");
  process.exit(1);
}

console.log("  ✓ 필수 파일 및 링크 확인");
console.log("build 통과");
