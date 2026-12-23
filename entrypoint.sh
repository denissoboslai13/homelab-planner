#!/bin/sh
set -e

mkdir -p /data
chown -R appuser:appuser /data

exec setpriv --reuid=1000 --regid=1000 --clear-groups "$@"
