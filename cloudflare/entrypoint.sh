#!/bin/sh
set -eu

mkdir -p "$UPLOAD_DIR"

if [ -n "${R2_BUCKET_NAME:-}" ] && [ -n "${AWS_ACCESS_KEY_ID:-}" ]; then
  bucket="$R2_BUCKET_NAME"
  if [ -n "${R2_BUCKET_PREFIX:-}" ]; then
    bucket="$bucket:$R2_BUCKET_PREFIX"
  fi

  /usr/local/bin/tigrisfs \
    --endpoint "https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com" \
    --region auto -f "$bucket" "$UPLOAD_DIR" &

  fuse_pid=$!
  attempt=0

  until mountpoint -q "$UPLOAD_DIR"; do
    if ! kill -0 "$fuse_pid" 2>/dev/null; then
      echo "tigrisfs exited before mounting R2" >&2
      exit 1
    fi
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 30 ]; then
      echo "timed out mounting R2" >&2
      exit 1
    fi
    sleep 1
  done
fi

exec "$@"
