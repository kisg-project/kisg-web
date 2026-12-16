#!/usr/bin/env bash

set -euo pipefail

pr="${1:-}"
mode="${2:-}"
if [ -z "$pr" ]; then
  echo "Pemakaian: bash scripts/merge-pr.sh <nomor-pr> [--check-only]"
  exit 2
fi

ROOT="$(git rev-parse --show-toplevel)"
REQUIRED_FILE="$ROOT/scripts/required-checks.txt"

bash "$ROOT/scripts/check-accounts.sh" --quick >/dev/null

fail() { echo "GAGAL $1"; exit 1; }

info="$(gh pr view "$pr" --json state,isDraft,baseRefName,headRefName,title,labels -q '[.state, (.isDraft|tostring), .baseRefName, .headRefName, .title, ([.labels[].name] | join(","))] | @tsv')"
IFS=$'\t' read -r state draft base head title labels <<< "$info"

[ "$state" = "OPEN" ] || fail "PR #$pr berstatus $state"
[ "$draft" = "false" ] || fail "PR #$pr masih draft"
[ "$base" = "main" ] || fail "base PR harus main (sekarang $base)"
[ "$head" != "main" ] || fail "head PR tidak boleh main"

printf '%s' "$title" | grep -Eq '^(feat|fix|chore|docs|refactor|test|perf|build|ci|style|revert)(\([a-z0-9-]+\))?!?: .+' \
  || fail "judul PR bukan Conventional Commits: $title"

git fetch -q origin "$base" "$head"
git merge-base --is-ancestor "origin/$base" "origin/$head" \
  || fail "branch $head tertinggal dari $base. Rebase atau merge $base dulu"

checks="$(gh pr checks "$pr" --json name,bucket -q '.[] | [.name, .bucket] | @tsv' || true)"
[ -n "$checks" ] || fail "belum ada check yang berjalan di PR #$pr"

not_green="$(printf '%s\n' "$checks" | awk -F'\t' '$2 != "pass" && $2 != "skipping" {print $1 " (" $2 ")"}')"
[ -z "$not_green" ] || fail "check belum hijau: $(echo "$not_green" | paste -sd ', ' -)"

require_check() {
  local required="$1" template=""
  case "$required" in
    *"("[0-9]*"/"[0-9]*")") template="${required%%(*}(\${{" ;;
  esac
  printf '%s\n' "$checks" | awk -F'\t' -v n="$required" -v t="$template" \
    '($1 == n && ($2 == "pass" || $2 == "skipping")) || (t != "" && (index($1, t) == 1 || index($1, "matrix.shard") > 0) && $2 == "skipping") {found=1} END {exit !found}' \
    || fail "check wajib '$required' tidak ada atau tidak lolos"
}

if [ -f "$REQUIRED_FILE" ]; then
  while IFS= read -r required; do
    case "$required" in ''|'#'*) continue ;; esac
    require_check "$required"
  done < "$REQUIRED_FILE"
fi

full_e2e=no
case ",$labels," in
  *",e2e:full,"*) full_e2e=yes ;;
esac
if [ "$full_e2e" = "yes" ]; then
  for shard in 1 2 3 4 5 6 7 8; do require_check "e2e ($shard/8)"; done
else
  for shard in 1 2 3 4 5 6 7 8; do require_check "e2e chromium ($shard/8)"; done
fi

echo "OK    PR #$pr ($head -> $base) siap di-merge"
[ "$mode" = "--check-only" ] && exit 0

gh pr merge "$pr" --squash --delete-branch --subject "$title (#$pr)"
