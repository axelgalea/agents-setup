#!/usr/bin/env sh
set -eu

file="${1:?Usage: audit-skill.sh <path/to/SKILL.md>}"
[ -f "$file" ] || { echo "ERROR: file not found: $file" >&2; exit 1; }

dir=$(dirname "$file")
lines=$(wc -l < "$file" | tr -d ' ')
words=$(wc -w < "$file" | tr -d ' ')
echo "METRICS: lines=$lines words=$words"

# Extract YAML frontmatter
fm=$(awk 'NR==1 && /^---$/ {in_fm=1; next} in_fm && /^---$/ {exit} in_fm {print}' "$file")
[ -n "$fm" ] || echo "WARN: missing YAML frontmatter"
printf '%s\n' "$fm" | grep -q '^name:' || echo "WARN: missing frontmatter 'name'"
printf '%s\n' "$fm" | grep -q '^description:' || echo "WARN: missing frontmatter 'description'"
printf '%s\n' "$fm" | grep -iq 'use when' || echo "WARN: description lacks 'Use when' trigger"
printf '%s\n' "$fm" | grep -iq 'do not use' || echo "INFO: description has no 'Do not use' boundary"

# Extract body after frontmatter
body=$(awk 'NR==1 && /^---$/ {in_fm=1; next} in_fm && /^---$/ {in_fm=0; next} !in_fm {print}' "$file")

# Scan for harness/model coupling and vague verbs (POSIX ERE boundaries)
leaks=$(printf '%s\n' "$body" | grep -iE '(^|[^a-zA-Z0-9_-])(claude|sonnet|opus|haiku|gemini|deepseek|gpt-[0-9]|cursor|windsurf|opencode|antigravity)([^a-zA-Z0-9_-]|$)' || true)
[ -z "$leaks" ] || printf 'WARN: harness/model coupling:\n%s\n' "$leaks"

vague=$(printf '%s\n' "$body" | grep -iE '(^|[^a-zA-Z0-9_-])(investigate|look into|figure out|try to|as needed|etc\.)([^a-zA-Z0-9_-]|$)' || true)
[ -z "$vague" ] || printf 'WARN: vague phrasing:\n%s\n' "$vague"

# Verify referenced shared scripts exist and are executable
refs=$(printf '%s\n' "$body" | grep -oE 'scripts/[A-Za-z0-9._-]+' | sort -u || true)
for ref in $refs; do
  name=${ref#scripts/}
  target=""
  for base in "$dir/scripts" "${HOME:-}/.agents/scripts" "$dir/../../scripts"; do
    if [ -f "$base/$name" ]; then
      target="$base/$name"
      break
    fi
  done
  if [ -z "$target" ]; then
    echo "WARN: missing referenced script: $ref"
  elif [ ! -x "$target" ]; then
    echo "WARN: script not executable (+x): $ref"
  fi
done
