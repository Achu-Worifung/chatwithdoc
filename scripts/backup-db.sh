#!/bin/sh
# Nightly Postgres backup for the droplet deploy (DEPLOY-DROPLET.md) — a
# droplet has no automatic backups the way DO's managed Postgres does.
# Dumps via `docker exec` into the postgres container (no extra tooling on
# the host), uploads to the same Spaces bucket used for documents under a
# backups/ prefix (via the official aws-cli image, so nothing extra gets
# installed on the host either), and prunes local copies older than 7 days.
# Remote copies are left to accumulate — cheap for gzip'd SQL dumps; add a
# Spaces lifecycle rule later if that ever needs capping.
#
# Installed as a cron job — see DEPLOY-DROPLET.md's Backups section.
set -eu

cd /root/chatwithdoc
. ./.env.production

BACKUP_DIR=/root/backups
STAMP=$(date -u +%Y%m%d-%H%M%S)
FILE="$BACKUP_DIR/chatwithdoc-$STAMP.sql.gz"

mkdir -p "$BACKUP_DIR"

docker exec chatwithdoc-postgres-1 pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > "$FILE"

docker run --rm \
  -v "$BACKUP_DIR:/backups" \
  -e AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID" \
  -e AWS_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY" \
  --entrypoint aws \
  amazon/aws-cli \
  --endpoint-url "$S3_ENDPOINT" \
  s3 cp "/backups/chatwithdoc-$STAMP.sql.gz" "s3://$S3_BUCKET/backups/chatwithdoc-$STAMP.sql.gz"

# Keep a week of local copies as a fast-restore path; Spaces holds the rest.
find "$BACKUP_DIR" -name 'chatwithdoc-*.sql.gz' -mtime +7 -delete

echo "backup-db: uploaded chatwithdoc-$STAMP.sql.gz"
