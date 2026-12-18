#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat >&2 <<'USAGE'
Usage (from the repository root):
  task-gate.sh backup   <backup_dir> <concrete_path...>
  task-gate.sh verify   --allowed <csv> [--baseline <csv>] [--accepted <csv>] [--exclude <csv>]
  task-gate.sh commit   --message <msg> --allowed <csv>
  task-gate.sh rollback --backup <backup_dir> --allowed <csv>
CSV sets accept Bash patterns. Filenames containing commas or newlines are unsupported.
USAGE
  exit 2
}

fail() { printf 'STATUS: FAIL (%s)\n' "$*" >&2; exit 1; }

match_any() {
  local path="$1" csv="$2" pat
  local -a pats=()
  [[ -n "$csv" ]] || return 1
  IFS=',' read -r -a pats <<< "$csv"
  for pat in "${pats[@]}"; do
    [[ -n "$pat" ]] || continue
    # Intentional Bash pattern matching, without pathname expansion.
    if [[ "$path" == $pat ]]; then return 0; fi
  done
  return 1
}

safe_path() {
  local path="$1" part prefix=""
  local -a parts=()
  [[ -n "$path" && "$path" != /* && "$path" != *','* && "$path" != *$'\n'* ]] || fail 'invalid repository-relative path'
  IFS='/' read -r -a parts <<< "$path"
  for part in "${parts[@]}"; do
    case "$part" in
      ''|.|..|.git) fail 'unsafe path component' ;;
      .env-example) ;;
      .env*) fail 'protected environment path' ;;
    esac
    prefix="${prefix:+$prefix/}$part"
    [[ ! -L "$prefix" ]] || fail 'symlink paths are unsupported'
  done
}

safe_csv() {
  local csv="$1" pat
  local -a pats=()
  [[ "$csv" != *$'\n'* ]] || fail 'newlines in CSV sets are unsupported'
  IFS=',' read -r -a pats <<< "$csv"
  for pat in "${pats[@]}"; do
    [[ -z "$pat" ]] || safe_path "$pat"
  done
}

collect_status() {
  # -z preserves spaces, tabs, quotes, and both sides of renames.
  git -c core.quotePath=false status --porcelain=v1 -z -uall > "$scratch/status"
  status_paths=() status_codes=()
  local entry xy path old
  while IFS= read -r -d '' entry; do
    xy="${entry:0:2}"; path="${entry:3}"
    status_paths+=("$path"); status_codes+=("$xy")
    if [[ "$xy" == *R* || "$xy" == *C* ]]; then
      IFS= read -r -d '' old || fail 'incomplete rename status'
      status_paths+=("$old"); status_codes+=("$xy")
    fi
  done < "$scratch/status"
}

select_allowed() {
  local i p
  selected=()
  for i in "${!status_paths[@]}"; do
    p="${status_paths[$i]}"
    if match_any "$p" "$allowed"; then
      safe_path "$p"
      [[ "${status_codes[$i]}" != *U* && "${status_codes[$i]}" != AA && "${status_codes[$i]}" != DD ]] || fail 'resolve merge conflicts first'
      selected+=("$p")
    fi
  done
  # A rename must include both paths, even when a baseline exemption exists.
  local entry xy dest source
  while IFS= read -r -d '' entry; do
    xy="${entry:0:2}"; dest="${entry:3}"
    if [[ "$xy" == *R* || "$xy" == *C* ]]; then
      IFS= read -r -d '' source || fail 'incomplete rename status'
      if match_any "$dest" "$allowed" || match_any "$source" "$allowed"; then
        match_any "$dest" "$allowed" && match_any "$source" "$allowed" || fail 'both rename paths must be allowed'
      fi
    fi
  done < "$scratch/status"
}

warn_diff() {
  local file="$1" suspect
  suspect="$(grep -E '^\+[^+]' "$file" | grep -E '(\.(skip|only|todo)\(|@ts-ignore|@ts-expect-error|\bas any\b|eslint-disable)' | head -n 10 || true)"
  if [[ -n "$suspect" ]]; then
    echo 'WARN: suspicious_additions'
    printf '%s\n' "$suspect"
  fi
}

cmd="${1:-}"
[[ -n "$cmd" ]] || usage
shift
repo="$(git rev-parse --show-toplevel)"
[[ "$(pwd -P)" == "$(cd "$repo" && pwd -P)" ]] || fail 'run from repository root'
scratch="$(mktemp -d "${TMPDIR:-/tmp}/task-gate.XXXXXXXX")"
trap 'rm -rf -- "$scratch"' EXIT

case "$cmd" in
  backup)
    backup_dir="${1:-}"
    [[ -n "$backup_dir" && $# -ge 2 ]] || usage
    shift
    for p in "$@"; do
      safe_path "$p"
      [[ ! -e "$p" || -f "$p" ]] || fail 'backup supports regular files only'
    done
    [[ ! -e "$backup_dir" ]] || fail 'backup directory already exists; do not overwrite it on retry'
    mkdir -p -- "$backup_dir/files"
    printf '%s\n' "$repo" > "$backup_dir/repo"
    git rev-parse HEAD > "$backup_dir/head"
    : > "$backup_dir/paths"
    backed=0
    for p in "$@"; do
      if [[ -f "$p" ]]; then
        mkdir -p -- "$backup_dir/files/$(dirname -- "$p")"
        cp -p -- "$p" "$backup_dir/files/$p"
        printf 'F\0%s\0' "$p" >> "$backup_dir/paths"
        backed=$((backed + 1))
      else
        printf 'M\0%s\0' "$p" >> "$backup_dir/paths"
      fi
    done
    git --literal-pathspecs diff --cached --binary -- "$@" > "$backup_dir/index.patch"
    touch -- "$backup_dir/ready"
    echo "BACKUP: OK ($backed files saved to $backup_dir)"
    ;;

  verify|commit|rollback)
    allowed="" baseline="" accepted="" exclude="" msg="" backup_dir=""
    while [[ $# -gt 0 ]]; do
      [[ $# -ge 2 ]] || usage
      case "$cmd:$1" in
        verify:--allowed|commit:--allowed|rollback:--allowed) allowed="$2" ;;
        verify:--baseline) baseline="$2" ;;
        verify:--accepted) accepted="$2" ;;
        verify:--exclude) exclude="$2" ;;
        commit:--message) msg="$2" ;;
        rollback:--backup) backup_dir="$2" ;;
        *) usage ;;
      esac
      shift 2
    done
    [[ -n "$allowed" ]] || usage
    for csv in "$allowed" "$baseline" "$accepted" "$exclude"; do safe_csv "$csv"; done
    collect_status
    select_allowed

    case "$cmd" in
      verify)
        violations=() empty_new=() untracked=()
        for i in "${!status_paths[@]}"; do
          p="${status_paths[$i]}"; xy="${status_codes[$i]}"
          if match_any "$p" "$allowed"; then
            if [[ "$xy" == '??' || "$xy" == A* || "$xy" == ' A' ]]; then
              if [[ ! -s "$p" ]]; then empty_new+=("$p"); fi
              if [[ "$xy" == '??' ]]; then untracked+=("$p"); fi
            fi
          elif match_any "$p" "$baseline" || match_any "$p" "$accepted" || match_any "$p" "$exclude"; then
            continue
          else
            violations+=("$xy $p")
          fi
        done
        if (( ${#violations[@]} > 0 || ${#empty_new[@]} > 0 )); then
          echo 'STATUS: FAIL'
          for p in "${violations[@]}"; do printf 'VIOLATION: %s\n' "$p"; done
          for p in "${empty_new[@]}"; do printf 'EMPTY_NEW_FILE: %s\n' "$p"; done
          exit 1
        fi
        if (( ${#selected[@]} > 0 )); then
          git --literal-pathspecs diff HEAD --stat -- "${selected[@]}"
          git --literal-pathspecs diff HEAD -U0 -- "${selected[@]}" > "$scratch/diff"
          for p in "${untracked[@]}"; do
            [[ -f "$p" ]] || fail 'new paths must be regular files'
            printf 'NEW: %s (%sB)\n' "$p" "$(wc -c < "$p" | tr -d ' ')"
            rc=0
            git diff --no-index -U0 -- /dev/null "$p" >> "$scratch/diff" || rc=$?
            (( rc <= 1 )) || fail 'could not inspect new file'
          done
          warn_diff "$scratch/diff"
          test_files=()
          for p in "${selected[@]}"; do
            if [[ "$p" == *test* || "$p" == *spec* ]]; then test_files+=("$p"); fi
          done
          if (( ${#test_files[@]} > 0 )); then
            git --literal-pathspecs diff HEAD -U0 -- "${test_files[@]}" > "$scratch/tests"
            del_exp="$(grep -E '^-[^-]' "$scratch/tests" | grep -cE '(expect\(|assert\.)' || true)"
            add_exp="$(grep -E '^\+[^+]' "$scratch/tests" | grep -cE '(expect\(|assert\.)' || true)"
            if (( del_exp > add_exp )); then
              echo "WARN: net_assertions_dropped (removed=$del_exp added=$add_exp)"
            fi
          fi
        fi
        echo "STATUS: PASS (${#selected[@]} allowed paths touched)"
        ;;

      commit)
        [[ -n "$msg" ]] || usage
        (( ${#selected[@]} > 0 )) || fail 'no changes in allowed write-set'
        stage_paths=()
        for p in "${selected[@]}"; do
          if [[ -e "$p" ]] || git --literal-pathspecs ls-files --error-unmatch -- "$p" > /dev/null 2>&1; then
            stage_paths+=("$p")
          fi
        done
        if (( ${#stage_paths[@]} > 0 )); then git --literal-pathspecs add -- "${stage_paths[@]}"; fi
        # --only excludes pre-existing staged changes outside this task.
        git --literal-pathspecs commit --only -m "$msg" -- "${selected[@]}" > /dev/null
        echo "COMMIT: $(git rev-parse --short HEAD) (${#selected[@]} paths)"
        ;;

      rollback)
        backed_paths=() backed_kinds=()
        restore_ref=HEAD
        if [[ -n "$backup_dir" && -e "$backup_dir" ]]; then
          [[ -f "$backup_dir/ready" ]] || fail 'incomplete backup'
          [[ "$(cat "$backup_dir/repo")" == "$repo" ]] || fail 'backup belongs to another repository'
          restore_ref="$(cat "$backup_dir/head")"
          git cat-file -e "$restore_ref^{commit}" || fail 'backup commit is unavailable'
          while IFS= read -r -d '' kind && IFS= read -r -d '' p; do
            safe_path "$p"
            match_any "$p" "$allowed" || fail 'backup path is outside allowed write-set'
            [[ "$kind" == F || "$kind" == M ]] || fail 'invalid backup record'
            if [[ "$kind" == F ]]; then
              [[ -f "$backup_dir/files/$p" && ! -L "$backup_dir/files/$p" ]] || fail 'missing backup file'
            fi
            backed_paths+=("$p"); backed_kinds+=("$kind")
          done < "$backup_dir/paths"
        elif [[ -n "$backup_dir" ]]; then
          # No backup is expected for initially clean per-task work.
          :
        fi
        # Include paths that the worker made clean, so original dirty files return.
        selected+=("${backed_paths[@]}")
        restored=0 reverted=0 removed=0
        for p in "${selected[@]}"; do
          safe_path "$p"
          [[ ! -e "$p" || -f "$p" ]] || fail 'rollback supports regular files only'
        done
        for p in "${selected[@]}"; do
          if git cat-file -e "$restore_ref:$p" 2>/dev/null; then
            git --literal-pathspecs restore --source="$restore_ref" --staged --worktree -- "$p"
            reverted=$((reverted + 1))
          else
            git --literal-pathspecs rm --cached --ignore-unmatch -- "$p" > /dev/null
            if [[ -f "$p" ]]; then rm -f -- "$p"; removed=$((removed + 1)); fi
          fi
        done
        for i in "${!backed_paths[@]}"; do
          p="${backed_paths[$i]}"
          if [[ "${backed_kinds[$i]}" == F ]]; then
            mkdir -p -- "$(dirname -- "$p")"
            cp -p -- "$backup_dir/files/$p" "$p"
            restored=$((restored + 1))
          else
            rm -f -- "$p"
          fi
        done
        if [[ -n "$backup_dir" && -s "$backup_dir/index.patch" ]]; then
          git apply --cached --binary "$backup_dir/index.patch"
        fi
        echo "ROLLBACK: OK (restored=$restored reverted=$reverted removed=$removed)"
        ;;
    esac
    ;;
  *) usage ;;
esac
