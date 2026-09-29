#!/usr/bin/env bash
# tdd-guard.sh — Claude Code PreToolUse hook (Edit|MultiEdit|Write).
#
# 규칙: 프로덕션 코드 파일(.py/.ts/.tsx/.js/.jsx)은 대응하는 테스트 파일이
#       이미 있어야 만들거나 고칠 수 있다. 테스트를 먼저 쓰라는 뜻이다.
#   - backend/app/x/y.py      → backend/tests/**/test_y*.py 또는 테스트가 app.x.y 를 import
#   - frontend/src/**/Foo.tsx → frontend/**/Foo.test.ts(x) 또는 Foo.spec.ts(x)
#   - 그 밖의 .py             → 저장소 어디든 test_<이름>*.py / <이름>_test.py
#   - 테스트 파일, 설정/타입/스타일, 프레임워크 골격, 코드가 아닌 파일은 항상 허용.
#
# 종료 코드: 0 = 허용, 2 = 차단(stderr가 Claude에게 전달된다).
# 끄기: Claude를 TDD_GUARD=off 로 실행한다 (예: TDD_GUARD=off claude).

set -uo pipefail

[[ "${TDD_GUARD:-on}" == "off" ]] && exit 0

input=$(cat)

# jq가 없으므로 python3로 JSON을 읽는다.
IFS=$'\t' read -r file_path cwd < <(printf '%s' "$input" | python3 -c '
import json, sys
d = json.load(sys.stdin)
ti = d.get("tool_input") or {}
print(ti.get("file_path") or ti.get("notebook_path") or "", d.get("cwd") or "", sep="\t")
' 2>/dev/null) || exit 0

[[ -z "$file_path" ]] && exit 0

root="${CLAUDE_PROJECT_DIR:-${cwd:-$PWD}}"
root="${root%/}"

# 상대 경로면 root 기준으로, 저장소 밖 파일은 관여하지 않는다.
[[ "$file_path" != /* ]] && file_path="$root/$file_path"
file_path=$(realpath -m "$file_path")
case "$file_path" in
  "$root"/*) rel="${file_path#"$root"/}" ;;
  *) exit 0 ;;
esac

block() {
  {
    echo "TDD guard: '$rel' 에 대응하는 테스트가 없습니다. 실패하는 테스트를 먼저 작성하세요 (Red → Green → Refactor)."
    echo "다음 중 하나를 먼저 만드세요:"
    printf '  - %s\n' "$@"
    echo "테스트가 이미 다른 이름으로 있다면 그 파일에서 이 모듈을 import하거나, 이름 규칙에 맞추세요."
  } >&2
  exit 2
}

name=$(basename "$rel")
dir=$(dirname "$rel")

# ── 0. 가드 자신은 Claude가 고치지 못하게 한다 (끄려면 TDD_GUARD=off) ──────────
if [[ "$rel" == "scripts/tdd-guard.sh" ]]; then
  echo "TDD guard: 가드 스크립트는 수정할 수 없습니다. 바꿔야 하면 사용자에게 요청하세요 (TDD_GUARD=off 로 실행)." >&2
  exit 2
fi

# ── 1. 코드가 아닌 파일은 항상 허용 ───────────────────────────────────────────
#   SQL(마이그레이션·stub·seed), 셸, 문서, 설정(json/yaml/toml/ini/env), 스타일, 에셋 등.
#   DB 변경의 검증은 db-reset + DB 규칙 검사 + repository 테스트(TDD 대상)가 맡는다.
case "$name" in
  *.py|*.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs) ;;
  *) exit 0 ;;
esac

# ── 2. 테스트 파일·테스트 지원 코드는 항상 허용 ───────────────────────────────
case "$name" in
  test_*.py|*_test.py|conftest.py) exit 0 ;;
  *.test.ts|*.test.tsx|*.test.js|*.test.jsx) exit 0 ;;
  *.spec.ts|*.spec.tsx|*.spec.js|*.spec.jsx) exit 0 ;;
  setupTests.ts|setupTests.tsx|vitest.setup.ts|test-setup.ts) exit 0 ;;
esac
case "/$rel/" in
  */tests/*|*/__tests__/*|*/__mocks__/*) exit 0 ;;   # backend/tests/**, 컴포넌트 옆 __tests__
  /e2e/*) exit 0 ;;                                  # Playwright 시나리오·설정·fixture
  /frontend/src/test/*|/frontend/src/mocks/*) exit 0 ;;  # Vitest 공용 유틸, MSW 핸들러
esac

# ── 3. 설정 파일 (어느 위치든) ────────────────────────────────────────────────
case "$name" in
  *.config.ts|*.config.js|*.config.mjs|*.config.cjs) exit 0 ;;  # vite/vitest/eslint/playwright/prettier
  .eslintrc.*|.prettierrc.*) exit 0 ;;
  *.d.ts) exit 0 ;;                                  # 타입 선언, openapi-typescript 생성물
esac

# ── 4. 영역별 규칙 ────────────────────────────────────────────────────────────
case "$rel" in

  # ---------------- Backend (FastAPI) ----------------
  backend/*.py)
    # 프레임워크 골격·설정·타입(Pydantic 모델)은 허용
    case "$name" in
      __init__.py|main.py|config.py|settings.py|constants.py|deps.py|dependencies.py|logging_config.py)
        exit 0 ;;
      schemas.py|models.py) exit 0 ;;
    esac
    case "/$rel/" in
      */schemas/*|*/models/*) exit 0 ;;              # 요청/응답 DTO
    esac
    stem="${name%.py}"
    tests_dir="$root/backend/tests"
    if [[ -d "$tests_dir" ]]; then
      # (a) 이름 규칙: test_<stem>*.py, <stem>_test.py
      if find "$tests_dir" -type f \( -name "test_${stem}*.py" -o -name "${stem}_test.py" \) -print -quit | grep -q .; then
        exit 0
      fi
      # (b) import 규칙: 테스트가 이 모듈을 import하고 있으면 허용
      if [[ "$rel" == backend/app/* ]]; then
        mod_path="${rel#backend/}"; mod_path="${mod_path%.py}"
        dotted="${mod_path//\//.}"                   # app.services.registration
        parent="${dotted%.*}"                        # app.services
        pat="(^|[^A-Za-z0-9_.])${dotted//./\\.}([^A-Za-z0-9_]|$)|from[[:space:]]+${parent//./\\.}[[:space:]]+import[[:space:]].*\\b${stem}\\b"
        if grep -rqE --include='*.py' "$pat" "$tests_dir"; then
          exit 0
        fi
      fi
    fi
    block "backend/tests/unit/.../test_${stem}.py   (DB 없이 도는 순수 로직)" \
          "backend/tests/db/.../test_${stem}.py     (repository·서비스·API, XE 필요)"
    ;;

  # ---------------- Frontend (React + Vite) ----------------
  frontend/*)
    # dev-shell은 포털을 흉내 내는 로컬 전용 페이지 → E2E가 검증
    [[ "$rel" == frontend/dev-shell/* ]] && exit 0
    # 앱 진입점·라우터·프로바이더 조립 (프레임워크 골격)
    case "$name" in
      main.ts|main.tsx|App.tsx|router.tsx|routes.tsx|providers.tsx|queryClient.ts) exit 0 ;;
      index.ts|index.js) exit 0 ;;                   # 배럴(re-export) 파일
      types.ts|*.types.ts|constants.ts|config.ts|env.ts|theme.ts) exit 0 ;;
    esac
    case "/$rel/" in
      */types/*|*/styles/*|*/assets/*|/frontend/public/*) exit 0 ;;
      */api/generated/*|*/api/schema*) exit 0 ;;      # openapi-typescript 생성물 (D5)
    esac
    # frontend/ 바로 아래 비-src 파일(스크립트 등)은 허용
    [[ "$rel" != frontend/src/* ]] && exit 0

    stem="${name%.*}"
    # index.tsx 컴포넌트는 폴더 이름으로 테스트를 찾는다 (Foo/index.tsx → Foo.test.tsx)
    [[ "$stem" == "index" ]] && stem=$(basename "$dir")
    if find "$root/frontend/src" -type f \
         \( -name "${stem}.test.ts" -o -name "${stem}.test.tsx" \
            -o -name "${stem}.spec.ts" -o -name "${stem}.spec.tsx" \
            -o -path "*/${stem}/index.test.tsx" -o -path "*/${stem}/index.test.ts" \) \
         -print -quit 2>/dev/null | grep -q .; then
      exit 0
    fi
    ext="${name##*.}"
    block "$dir/${stem}.test.${ext}" "$dir/__tests__/${stem}.test.${ext}"
    ;;

  # ---------------- DB 도구 (마이그레이션 적용기, DB 규칙 검사) ----------------
  # 그 밖의 파이썬: 저장소 어디든 test_<stem>*.py 가 있으면 허용
  *.py)
    stem="${name%.py}"
    if find "$root" -path "$root/node_modules" -prune -o -path "$root/.git" -prune -o \
         -path "*/.venv" -prune -o -type f \
         \( -name "test_${stem}*.py" -o -name "${stem}_test.py" \) -print -quit 2>/dev/null | grep -q .; then
      exit 0
    fi
    block "$dir/tests/test_${stem}.py" "backend/tests/unit/test_${stem}.py"
    ;;

  # 그 밖의 JS/TS (루트 도구 스크립트 등)는 허용
  *) exit 0 ;;
esac
