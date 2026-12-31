#!/bin/sh
# WebKit starts its helpers independently of the editor's dynamic loader.
set -eu
exec ./libc/ld-linux-x86-64.so.2 --inhibit-cache --library-path "$PWD/libc:$PWD/lib" \
     "$PWD/bin/${0##*/}" "$@"
