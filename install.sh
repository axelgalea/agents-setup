#!/bin/sh
set -eu

if [ -z "${HOME:-}" ]; then
  echo "HOME is not set" >&2
  exit 1
fi

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SOURCE="$ROOT/skills"
AGENTS="$HOME/.agents/skills"

link_skill() {
  target=$1
  dest=$2

  if [ -L "$dest" ]; then
    ln -sfn "$target" "$dest"
  elif [ -e "$dest" ]; then
    rm -rf "$dest"
    ln -s "$target" "$dest"
  else
    ln -s "$target" "$dest"
  fi
}

prune_dangling() {
  dir=$1
  [ -d "$dir" ] || return 0
  for entry in "$dir"/*; do
    if [ -L "$entry" ] && [ ! -e "$entry" ]; then
      rm -f "$entry"
    fi
  done
}

mkdir -p "$AGENTS"
prune_dangling "$AGENTS"

# Link each skill in this repo into ~/.agents/skills.
for src in "$SOURCE"/*; do
  [ -d "$src" ] || continue
  [ -f "$src/SKILL.md" ] || continue
  name=$(basename "$src")
  link_skill "$src" "$AGENTS/$name"
done

# Link shared deterministic scripts so installed skills can invoke them.
if [ -d "$ROOT/scripts" ]; then
  if [ -L "$HOME/.agents/scripts" ] || [ ! -e "$HOME/.agents/scripts" ]; then
    ln -sfn "$ROOT/scripts" "$HOME/.agents/scripts"
  else
    echo "Error: $HOME/.agents/scripts exists and is not a symlink" >&2
    exit 1
  fi
fi

for target_dir in \
  "$HOME/.claude/skills" \
  "$HOME/.codex/skills" \
  "$HOME/.gemini/config/skills" \
  "$HOME/.gemini/antigravity/global_skills"; do
  prune_dangling "$target_dir"
done

# Link every global agent skill into each agent's global skills directory.
for src in "$AGENTS"/*; do
  [ -d "$src" ] || continue
  [ -f "$src/SKILL.md" ] || continue
  name=$(basename "$src")

  for target_dir in \
    "$HOME/.claude/skills" \
    "$HOME/.codex/skills" \
    "$HOME/.gemini/config/skills" \
    "$HOME/.gemini/antigravity/global_skills"; do
    mkdir -p "$target_dir"
    link_skill "$AGENTS/$name" "$target_dir/$name"
  done
done

echo "Installed $(find "$SOURCE" -mindepth 1 -maxdepth 1 -type d | wc -l | tr -d ' ') repo skills into $AGENTS"
echo "Linked $(find "$AGENTS" -mindepth 1 -maxdepth 1 -exec test -f '{}/SKILL.md' ';' -print | wc -l | tr -d ' ') global skills for Claude Code, Codex, and agy"
