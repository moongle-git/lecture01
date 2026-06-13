# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트 개요

"오늘 뭐 먹지?" — 점심 메뉴를 룰렛으로 골라주는 단일 페이지 웹 앱. 빌드 도구·프레임워크·런타임 의존성이 **전혀 없는** 바닐라 HTML/CSS/JS다. `index.html`을 브라우저에서 직접 열면(`file://`) 그대로 동작한다.

## 명령어

```bash
npm run lint    # 모든 JS 파일을 node --check 로 문법 검사 (scripts/lint.js)
npm run build   # 필수 파일 존재 + index.html 의 css/js 링크 무결성 검사 (scripts/build-check.js)
npm test        # HTML↔JS 계약 스모크 테스트 (scripts/test.js)

open index.html # 앱 실행 (별도 서버 불필요)
```

- 의존성이 없으므로 `npm install` 은 필요 없다 (`node_modules` 없음).
- 검증 스크립트는 모두 순수 Node.js 이며 외부 패키지를 쓰지 않는다.
- 테스트 러너가 없어 "단일 테스트 실행" 개념은 없다. `scripts/test.js` 안에 `check()` 단언들이 나열되어 있고, 특정 항목만 보려면 그 파일을 직접 수정/실행한다.

## 아키텍처

세 파일이 핵심이며 모듈 시스템을 쓰지 않는다(`type="module"` 미사용 — `file://` 호환 목적).

- **`index.html`** — 마크업과 요소 ID만 정의. 로직 없음.
- **`style.css`** — `:root` CSS 변수로 테마. 카테고리 색상은 `.badge.한식/.일식/.양식` 클래스로 매핑.
- **`app.js`** — 전체 로직. 즉시실행함수(IIFE) 안에 캡슐화되며 전역을 오염시키지 않는다.

### app.js 의 동작 흐름

1. **상태**는 모듈 변수 `menus` / `history` / `settings` 세 개. 각각 `localStorage` 키 `mealRoulette.menus|history|settings` 와 1:1 대응한다. 모든 변경 액션은 상태 수정 → `save()` → `render()` 순서를 지킨다.
2. **`computeCandidates()`** 가 단일 진실 공급원: 카테고리 필터 적용 → `excludeRecent` 시 히스토리 상위 N개 제외. **제외로 후보가 0이 되면 제외를 무시하고 폴백**하며 `note` 를 반환한다(빈 룰렛 방지의 핵심 불변식).
3. **룰렛**은 `<canvas id="wheel">` 에 `drawWheel(rotation)` 로 그린다. 스핀은 `requestAnimationFrame` + ease-out-cubic 으로 회전각을 애니메이션하며, 당첨 세그먼트 중앙이 12시 포인터(`-π/2`)에 정렬되도록 목표 각도를 역산한다. `currentRotation` 으로 회전이 누적되어 연속 스핀이 자연스럽다.
4. **`isSpinning`** 플래그가 스핀 중 재진입과 컨트롤 조작을 막는다. 스핀 중에는 `render()` 의 `drawWheel` 호출을 건너뛴다(애니메이션 프레임이 캔버스를 소유).

### HTML↔JS 계약 (중요)

`app.js` 는 `getElementById` 와 `$("...")` 헬퍼로 요소를 참조한다. HTML 의 ID 나 `data-category` 버튼을 바꾸면 이 계약이 깨진다. **`npm test` 가 바로 이 계약(참조 ID 전부 존재 + 필터 버튼 4종 + 캔버스/버튼 존재)을 검증**하므로, 마크업을 수정했다면 반드시 테스트를 돌려 드리프트를 확인할 것.

## .claude/ 자동화

이 저장소에는 검증용 Claude Code 설정이 포함되어 있다.

- **`.claude/skills/code-review/`** — 코드 리뷰 방법론 스킬(`/code-review` 로 호출). 체크리스트와 🔴/🟡/🟢 보고 형식을 정의.
- **`.claude/agents/code-reviewer.md`** — 리뷰 서브에이전트. 실행 시 먼저 `code-review` 스킬을 로드한 뒤 그 절차를 따른다(수정 없이 리뷰만).
- **`.claude/hooks/pre-commit-check.js`** + **`.claude/settings.json`** — `PreToolUse`(Bash) 훅. Claude 가 실행하려는 명령이 `git commit` 이면 그 전에 `lint → build → test` 를 돌리고, 실패 시 **exit 2 로 커밋을 차단**한다(그 외 명령은 즉시 통과). 따라서 lint/build/test 가 깨진 상태로는 Claude 를 통한 커밋이 막힌다.

> 이 폴더는 아직 git 저장소가 아니다. 프리커밋 훅을 실제로 동작시키려면 `git init` 이 필요하다.
