#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: commit.sh [options] [-- <path>...]

Options:
  -a, --all                Stage all changes (git add -A)
  -u, --update             Stage tracked changes (git add -u)
  -m, --message <subject>  Use this commit message and skip model generation
      --amend              Amend the latest commit
      --push               Push after committing
      --remote <name>      Remote to push to (implies --push)
      --branch <name>      Branch to push to (implies --push)
      --dry-run            Show the commit message and actions without changing Git state
      --backend <name>     Model CLI: auto, opencode, agy, claude, codex
      --model <id>         Model override for the selected backend
  -h, --help               Show this help
EOF
}

STAGE_ALL=0
STAGE_UPDATE=0
AMEND=0
DO_PUSH=0
DRY_RUN=0
MESSAGE=""
REMOTE=""
BRANCH=""
BACKEND="${GIT_COMMIT_BACKEND:-auto}"
MODEL="${GIT_COMMIT_MODEL:-}"
FILES=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    -a|--all)
      STAGE_ALL=1
      shift
      ;;
    -u|--update)
      STAGE_UPDATE=1
      shift
      ;;
    -m|--message)
      [[ $# -ge 2 ]] || { echo "Error: --message requires a value" >&2; exit 2; }
      MESSAGE="$2"
      shift 2
      ;;
    --amend)
      AMEND=1
      shift
      ;;
    --push)
      DO_PUSH=1
      shift
      ;;
    --remote)
      [[ $# -ge 2 ]] || { echo "Error: --remote requires a value" >&2; exit 2; }
      REMOTE="$2"
      DO_PUSH=1
      shift 2
      ;;
    --branch)
      [[ $# -ge 2 ]] || { echo "Error: --branch requires a value" >&2; exit 2; }
      BRANCH="$2"
      DO_PUSH=1
      shift 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --backend)
      [[ $# -ge 2 ]] || { echo "Error: --backend requires a value" >&2; exit 2; }
      BACKEND="$2"
      shift 2
      ;;
    --model)
      [[ $# -ge 2 ]] || { echo "Error: --model requires a value" >&2; exit 2; }
      MODEL="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    --)
      shift
      while [[ $# -gt 0 ]]; do
        FILES+=("$1")
        shift
      done
      ;;
    -*)
      echo "Error: unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
    *)
      FILES+=("$1")
      shift
      ;;
  esac
done

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || {
  echo "Error: not inside a Git repository" >&2
  exit 1
}

if [[ "$DO_PUSH" -eq 1 ]]; then
  if [[ -n "$BRANCH" && -z "$REMOTE" ]]; then
    if git remote get-url origin >/dev/null 2>&1; then
      REMOTE="origin"
    else
      echo "Error: --branch specified without --remote and no 'origin' remote exists" >&2
      exit 1
    fi
  elif [[ -z "$REMOTE" && -z "$BRANCH" ]]; then
    if ! git rev-parse --abbrev-ref --symbolic-full-name '@{u}' >/dev/null 2>&1; then
      echo "Error: no upstream configured for current branch; pass --remote and --branch" >&2
      exit 1
    fi
  fi
fi

if [[ "$DRY_RUN" -eq 0 ]]; then
  if [[ "$STAGE_ALL" -eq 1 ]]; then
    git add -A
  elif [[ "$STAGE_UPDATE" -eq 1 ]]; then
    git add -u
  fi
  if [[ ${#FILES[@]} -gt 0 ]]; then
    git add -- "${FILES[@]}"
  fi
fi

collect_diff() {
  local recent stat diff
  recent="$(git log -n 5 --format='%s' 2>/dev/null || true)"
  if [[ "$DRY_RUN" -eq 1 && ( "$STAGE_ALL" -eq 1 || "$STAGE_UPDATE" -eq 1 || ${#FILES[@]} -gt 0 ) ]]; then
    if [[ ${#FILES[@]} -gt 0 ]]; then
      stat="$(git diff HEAD --stat -- "${FILES[@]}" 2>/dev/null || git diff --stat -- "${FILES[@]}")"
      diff="$(git diff HEAD -- "${FILES[@]}" ':(exclude)*lock*' ':(exclude)*.lock' ':(exclude)*.min.js' ':(exclude)*.min.css' 2>/dev/null | head -c 16000 || true)"
    else
      stat="$(git diff HEAD --stat 2>/dev/null || git diff --stat)"
      diff="$(git diff HEAD -- . ':(exclude)*lock*' ':(exclude)*.lock' ':(exclude)*.min.js' ':(exclude)*.min.css' 2>/dev/null | head -c 16000 || true)"
    fi
  elif [[ ${#FILES[@]} -gt 0 && "$STAGE_ALL" -eq 0 && "$STAGE_UPDATE" -eq 0 ]]; then
    stat="$(git diff --cached --stat -- "${FILES[@]}")"
    diff="$(git diff --cached -- "${FILES[@]}" ':(exclude)*lock*' ':(exclude)*.lock' ':(exclude)*.min.js' ':(exclude)*.min.css' | head -c 16000)"
  else
    stat="$(git diff --cached --stat)"
    diff="$(git diff --cached -- . ':(exclude)*lock*' ':(exclude)*.lock' ':(exclude)*.min.js' ':(exclude)*.min.css' | head -c 16000)"
  fi

  if [[ -n "$recent" ]]; then
    printf 'Recent commit subjects:\n%s\n\n' "$recent"
  fi
  printf 'Diff stat:\n%s\n\nDiff:\n%s\n' "$stat" "$diff"
}

if [[ "$DRY_RUN" -eq 0 && "$AMEND" -eq 0 ]]; then
  if [[ ${#FILES[@]} -gt 0 && "$STAGE_ALL" -eq 0 && "$STAGE_UPDATE" -eq 0 ]]; then
    if git diff --cached --quiet -- "${FILES[@]}"; then
      echo "Error: no changes in specified paths to commit" >&2
      exit 1
    fi
  elif git diff --cached --quiet; then
    echo "Error: nothing staged to commit" >&2
    exit 1
  fi
fi

SYSTEM_PROMPT="Write a single-line Git commit subject (max 72 chars) for this diff. Match the style of recent commit subjects if provided. Output only the commit subject, with no quotes, markdown, or explanation."

clean_subject() {
  local raw="$1"
  local line=""
  while IFS= read -r l; do
    # Strip ANSI escape codes and trim whitespace
    l="$(printf '%s' "$l" | sed -E 's/\x1B\[[0-9;]*[mK]//g; s/^[[:space:]]+//; s/[[:space:]]+$//')"
    [[ -z "$l" ]] && continue
    # Skip CLI header lines like "> build · model"
    [[ "$l" == "> "* ]] && continue
    line="$l"
    break
  done <<< "$raw"

  # Strip surrounding backticks or quotes
  line="${line#\`}"
  line="${line%\`}"
  line="${line#\"}"
  line="${line%\"}"
  line="${line#\'}"
  line="${line%\'}"

  if [[ -z "$line" ]]; then
    return 1
  fi
  case "$line" in
    Error:*|error:*|"You've hit your"*|"Usage limit"*|"Rate limit"*)
      return 1
      ;;
  esac
  if [[ ${#line} -gt 120 ]]; then
    return 1
  fi
  printf '%s' "$line"
}

try_backend() {
  local name="$1"
  local diff_input="$2"
  local raw=""
  local prompt
  prompt="$(printf '%s\n\n%s' "$SYSTEM_PROMPT" "$diff_input")"

  case "$name" in
    opencode)
      command -v opencode >/dev/null 2>&1 || return 1
      local oc_model="${MODEL:-opencode-go/deepseek-v4.1-flash#low}"
      raw="$(printf '%s\n' "$prompt" | opencode run --archived -m "$oc_model" 2>/dev/null)" || return 1
      ;;
    agy)
      command -v agy >/dev/null 2>&1 || return 1
      local agy_args=(--print="$prompt" --model "${MODEL:-gemini-4-hydrogen-low}" --effort low --disable-slash-commands)
      raw="$(agy "${agy_args[@]}" 2>/dev/null)" || return 1
      ;;
    claude)
      command -v claude >/dev/null 2>&1 || return 1
      raw="$(claude -p --model "${MODEL:-haiku}" --effort low --tools "" --no-session-persistence --system-prompt "$SYSTEM_PROMPT" <<< "$diff_input" 2>/dev/null)" || return 1
      ;;
    codex)
      command -v codex >/dev/null 2>&1 || return 1
      local codex_args=(exec -)
      if [[ -n "$MODEL" ]]; then
        codex_args=(exec -m "$MODEL" -)
      fi
      raw="$(printf '%s\n' "$prompt" | codex "${codex_args[@]}" 2>/dev/null)" || return 1
      ;;
    *)
      echo "Error: unknown backend: $name" >&2
      exit 2
      ;;
  esac

  clean_subject "$raw"
}

if [[ -z "$MESSAGE" ]]; then
  DIFF_INPUT="$(collect_diff)"
  if [[ "$BACKEND" == "auto" ]]; then
    for candidate in opencode agy claude codex; do
      if MESSAGE="$(try_backend "$candidate" "$DIFF_INPUT")"; then
        break
      fi
    done
  else
    MESSAGE="$(try_backend "$BACKEND" "$DIFF_INPUT" || true)"
  fi

  if [[ -z "$MESSAGE" ]]; then
    echo "Error: failed to generate commit message (tried backend: $BACKEND). Pass -m <subject> or check model auth/limits." >&2
    exit 1
  fi
fi

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "message: $MESSAGE"
  if [[ "$DO_PUSH" -eq 1 ]]; then
    if [[ -n "$REMOTE" || -n "$BRANCH" ]]; then
      echo "push: ${REMOTE:-origin} ${BRANCH:-HEAD}"
    else
      echo "push: $(git rev-parse --abbrev-ref --symbolic-full-name '@{u}')"
    fi
  fi
  exit 0
fi

COMMIT_ARGS=(commit -m "$MESSAGE")
if [[ "$AMEND" -eq 1 ]]; then
  COMMIT_ARGS=(commit --amend -m "$MESSAGE")
fi
if [[ ${#FILES[@]} -gt 0 && "$STAGE_ALL" -eq 0 && "$STAGE_UPDATE" -eq 0 ]]; then
  COMMIT_ARGS+=(--only -- "${FILES[@]}")
fi
git "${COMMIT_ARGS[@]}" >/dev/null

HASH="$(git rev-parse --short HEAD)"
SUBJECT="$(git log -1 --format='%s')"
echo "commit: $HASH $SUBJECT"

if [[ "$DO_PUSH" -eq 1 ]]; then
  if [[ -n "$REMOTE" && -n "$BRANCH" ]]; then
    git push -q "$REMOTE" "$BRANCH"
    echo "push: $REMOTE/$BRANCH"
  elif [[ -n "$REMOTE" ]]; then
    CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
    git push -q "$REMOTE" "$CURRENT_BRANCH"
    echo "push: $REMOTE/$CURRENT_BRANCH"
  else
    UPSTREAM="$(git rev-parse --abbrev-ref --symbolic-full-name '@{u}')"
    git push -q
    echo "push: $UPSTREAM"
  fi
fi
