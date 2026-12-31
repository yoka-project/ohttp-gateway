#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

die() {
	echo "release: $*" >&2
	exit 1
}

notes() {
	awk -v title="$1" '/^## /{on = $2 == title; next} on' CHANGELOG.md | sed -e '/./,$!d'
}

release() {
	[ "$(git branch --show-current)" = main ] || die "not on main"
	[ -z "$(git status --porcelain)" ] || die "uncommitted changes"
	git fetch --quiet --tags origin main
	[ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ] || die "main differs from origin"
	[ -n "$(notes Unreleased)" ] || die "CHANGELOG.md has nothing under Unreleased"

	last=$(git tag --list 'v[0-9]*' --sort=-v:refname | head -n 1)
	next=$(echo "${last:-v0.0.0}" | awk -F'[v.]' -v bump="$1" '
		bump == "major" { print $2 + 1 ".0.0" }
		bump == "minor" { print $2 "." $3 + 1 ".0" }
		bump == "patch" { print $2 "." $3 "." $4 + 1 }')
	[ -n "$next" ] || die "bump is patch, minor or major"

	awk -v title="## $next ($(date +%F))" '{print} /^## Unreleased$/{print "\n" title}' CHANGELOG.md > CHANGELOG.md.next
	mv CHANGELOG.md.next CHANGELOG.md
	git commit --quiet -m "chore: release v$next" CHANGELOG.md
	git tag -a "v$next" -m "v$next"
	git push --atomic origin main "v$next"
}

case "${1:-}" in
notes) notes "${2#v}" ;;
patch | minor | major) release "$1" ;;
*) die "patch|minor|major, or notes <version>" ;;
esac
