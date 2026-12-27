#!/usr/bin/env bash
# Copies 11 free skills into this project, pinned to the versions that were reviewed.
set -euo pipefail
root="$(pwd)"; dest="$root/.claude/skills"; mkdir -p "$dest"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
get() { # repo commit source-folder skill...
  local repo=$1 commit=$2 base=$3; shift 3
  local dir="$tmp/$(basename "$repo")"
  [ -d "$dir" ] || { git clone -q "https://github.com/$repo" "$dir"; git -C "$dir" checkout -q "$commit"; }
  for s in "$@"; do rm -rf "${dest:?}/$s"; cp -R "$dir/$base/$s" "$dest/$s"
    [ -f "$dest/$s/LICENSE" ] || [ -f "$dest/$s/LICENSE.txt" ] || cp "$dir"/LICENSE* "$dest/$s/" 2>/dev/null || true
  done
}
get CloudAI-X/threejs-skills 9dd1234d3a3bbc23be6d0d46bce63c2962b940c6 skills threejs-fundamentals threejs-geometry threejs-materials \
  threejs-lighting threejs-textures threejs-shaders threejs-postprocessing threejs-performance
get gamedev-skills/awesome-gamedev-agent-skills 2edd54a2af7234030770e862b155057df79988be skills/web-engines web-game-playtest
get gamedev-skills/awesome-gamedev-agent-skills 2edd54a2af7234030770e862b155057df79988be skills/disciplines game-feel
get anthropics/skills 719bc4d770751e89b8937629f83a2f87bcdef070 skills frontend-design
echo "Installed $(ls "$dest" | wc -l | tr -d ' ') skills in .claude/skills"
