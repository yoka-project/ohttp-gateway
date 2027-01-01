#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

name=$1
rm -rf dist
mkdir dist
for target in darwin/amd64 darwin/arm64 linux/amd64 linux/arm64 windows/amd64 windows/arm64; do
	os=${target%/*} arch=${target#*/}
	ext=
	[ "$os" = windows ] && ext=.exe
	base=$name-$os-$arch
	folder=dist/$base.d
	mkdir "$folder"
	CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath -ldflags='-s -w' -o "dist/$base$ext" "./cmd/$name"
	cp "dist/$base$ext" "$folder/$name$ext"
	cp LICENSE README.md "$folder"
	case $os in
	windows) (cd "$folder" && zip -q "../$base.zip" *) ;;
	*) (cd "$folder" && tar -czf "../$base.tar.gz" *) ;;
	esac
	rm -r "$folder"
done
cd dist
shasum -a 256 "$name"-* > checksums.txt
