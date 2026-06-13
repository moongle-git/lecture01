#!/usr/bin/env node
"use strict";
/* test: 브라우저 없이 돌릴 수 있는 구조 검증 스모크 테스트 (의존성 없음).
   app.js 와 index.html 사이의 계약(요소 ID, 필터 버튼)이 깨지지 않았는지 확인한다. */
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const js = fs.readFileSync(path.join(root, "app.js"), "utf8");

const failures = [];
function check(cond, msg) {
  if (cond) {
    console.log(`  ✓ ${msg}`);
  } else {
    failures.push(msg);
    console.error(`  ✗ ${msg}`);
  }
}

// HTML 안의 모든 id 수집
const htmlIds = new Set(
  [...html.matchAll(/id=["']([^"']+)["']/g)].map((m) => m[1])
);

// app.js 가 참조하는 요소 id 수집: getElementById("x") 와 $("x")
const refs = new Set();
for (const m of js.matchAll(/getElementById\(["']([^"']+)["']\)/g)) refs.add(m[1]);
for (const m of js.matchAll(/\$\(["']([^"']+)["']\)/g)) refs.add(m[1]);

// 1) app.js 가 참조하는 모든 id 가 HTML 에 존재
for (const id of refs) {
  check(htmlIds.has(id), `app.js 가 참조하는 #${id} 가 index.html 에 존재`);
}

// 2) 카테고리 필터 버튼 4종 존재
for (const cat of ["전체", "한식", "일식", "양식"]) {
  check(html.includes(`data-category="${cat}"`), `카테고리 필터 버튼 존재: ${cat}`);
}

// 3) 캔버스 룰렛과 돌리기 버튼 존재
check(/<canvas[^>]*id=["']wheel["']/.test(html), "룰렛 캔버스(#wheel) 존재");
check(htmlIds.has("spinBtn"), "돌리기 버튼(#spinBtn) 존재");

// 4) localStorage 키 프리픽스 일관성
check(js.includes("mealRoulette."), "localStorage 키 프리픽스(mealRoulette.) 사용");

console.log(`\n총 ${refs.size + 7}개 검증 중 ${failures.length}개 실패`);
if (failures.length) {
  console.error("test 실패");
  process.exit(1);
}
console.log("test 통과");
