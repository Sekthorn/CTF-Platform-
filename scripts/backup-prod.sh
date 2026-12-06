#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.."

set -a
source /etc/websec/backup.env
set +a
: "${AGE_RECIPIENT:?Set the age public recipient}" "${S3_BUCKET:?Set the backup bucket}" "${AWS_ENDPOINT_URL:?Set the HTTPS S3 endpoint}"
[[ "$AWS_ENDPOINT_URL" == https://* ]]
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-auto}" AWS_RETRY_MODE=standard AWS_MAX_ATTEMPTS=4
export AWS_PAGER=""

notify() {
    if [[ -n "${BACKUP_PING_URL:-}" ]]; then
        curl -fsS --max-time 8 --retry 2 "$BACKUP_PING_URL$1" >/dev/null || true
    fi
}
exec 8> infrastructure/nginx/runtime/backup.lock
flock -n 8
temp=$(mktemp -d)
clean() {
    local result=$?
    trap - EXIT
    if (( result != 0 )); then notify /fail; fi
    rm -f -- "$temp/db.sql.gz.age"
    rmdir -- "$temp"
    exit "$result"
}
trap clean EXIT
notify /start

object="websec/mysql/$(date -u +%Y/%m/%d)/db-$(date -u +%H%M%S)-$(openssl rand -hex 4).sql.gz.age"
bash scripts/prod-compose.sh exec -T mysql sh -ec '
    export MYSQL_PWD="$MYSQL_PASSWORD"
    exec mysqldump --protocol=socket --socket=/tmp/mysql.sock --user="$MYSQL_USER" \
      --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF \
      --skip-lock-tables --hex-blob "$MYSQL_DATABASE"
' | gzip -c | age -r "$AGE_RECIPIENT" -o "$temp/db.sql.gz.age"

aws --endpoint-url "$AWS_ENDPOINT_URL" s3 cp "$temp/db.sql.gz.age" "s3://$S3_BUCKET/$object" --only-show-errors
uploaded=$(aws --endpoint-url "$AWS_ENDPOINT_URL" s3api head-object \
    --bucket "$S3_BUCKET" --key "$object" --query ContentLength --output text)
[[ "$uploaded" == "$(wc -c < "$temp/db.sql.gz.age" | tr -d ' ')" ]]
printf '%s\n' "s3://$S3_BUCKET/$object"
notify ""
