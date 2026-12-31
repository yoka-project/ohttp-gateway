#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

name=$1
rm -rf dist
mkdir dist
for target in darwin/amd64 darwin/arm64 linux/amd64 linux/arm64 windows/amd64 windows/arm64; do
	os=${target%/*} arch=${target#*/}
	folder=dist/$name-$os-$arch
	CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath -ldflags='-s -w' -o "$folder/" "./cmd/$name"
	cp LICENSE README.md "$folder"
	case $os in
	windows) (cd "$folder" && zip -q "../$name-$os-$arch.zip" *) ;;
	*) (cd "$folder" && tar -czf "../$name-$os-$arch.tar.gz" *) ;;
	esac
	rm -r "$folder"
done
cd dist
shasum -a 256 *.tar.gz *.zip > checksums.txt
