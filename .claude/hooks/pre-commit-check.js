#!/usr/bin/env node
"use strict";
/*
 * Claude Code PreToolUse 훅 (Bash 매처).
 * Claude 가 실행하려는 Bash 명령이 `git commit` 이면 그 전에
 * lint → build → test 를 돌리고, 하나라도 실패하면 커밋을 차단한다.
 *
 * 종료 코드 규약:
 *   0  → 통과(또는 git commit 이 아님). 도구 호출 그대로 진행.
 *   2  → 차단. stderr 내용이 Claude 에게 전달되어 커밋이 막힘.
 */
const fs = require("fs");
const { execSync } = require("child_process");

// 1) stdin(JSON)에서 실행될 명령어 추출
let raw = "";
try {
  raw = fs.readFileSync(0, "utf8");
} catch (e) {
  /* stdin 없음 */
}

let command = "";
try {
  const payload = JSON.parse(raw || "{}");
  command = (payload.tool_input && payload.tool_input.command) || "";
} catch (e) {
  /* 파싱 실패 시 빈 명령으로 간주 → 통과 */
}

// 2) git commit 이 아니면 즉시 통과 (다른 모든 Bash 명령에 영향 없음)
const isGitCommit = /\bgit\b[\s\S]*?\bcommit\b/.test(command);
if (!isGitCommit) {
  process.exit(0);
}

// 3) 프로젝트 루트에서 lint → build → test 순차 실행
const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const steps = [
  { name: "lint", cmd: "npm run --silent lint" },
  { name: "build", cmd: "npm run --silent build" },
  { name: "test", cmd: "npm run --silent test" },
];

for (const step of steps) {
  try {
    execSync(step.cmd, { cwd: projectDir, stdio: "pipe" });
  } catch (e) {
    const out =
      (e.stdout ? e.stdout.toString() : "") +
      (e.stderr ? e.stderr.toString() : "");
    process.stderr.write(
      `\n🚫 커밋 차단 — [${step.name}] 단계 실패\n\n${out.trim()}\n\n` +
        `위 문제를 수정한 뒤 다시 커밋하세요.\n`
    );
    process.exit(2);
  }
}

process.stderr.write("✅ lint · build · test 모두 통과 — 커밋을 진행합니다.\n");
process.exit(0);
