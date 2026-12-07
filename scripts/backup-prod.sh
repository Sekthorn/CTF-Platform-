#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.."

mode=${1:-offsite}
exec 8> infrastructure/nginx/runtime/backup.lock
flock -n 8
case "$mode" in
    offsite)
        set -a
        source /etc/websec/backup.env
        set +a
        : "${AGE_RECIPIENT:?Set the age public recipient}" "${S3_BUCKET:?Set the backup bucket}" "${AWS_ENDPOINT_URL:?Set the HTTPS S3 endpoint}"
        [[ "$AWS_ENDPOINT_URL" == https://* ]]
        export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-auto}" AWS_RETRY_MODE=standard AWS_MAX_ATTEMPTS=4
        export AWS_PAGER=""
        temp=$(mktemp -d)
        ;;
    --local)
        backup_dir=backups/production
        install -d -m 0700 "$backup_dir"
        identity="$backup_dir/recovery.agekey"
        if [[ ! -e "$identity" ]]; then age-keygen -o "$identity"; fi
        chmod 0600 "$identity"
        AGE_RECIPIENT=$(age-keygen -y "$identity")
        temp=$(mktemp -d "$backup_dir/.backup.XXXXXX")
        ;;
    *) echo 'Usage: bash scripts/backup-prod.sh [--local]' >&2; exit 2 ;;
esac

notify() {
    if [[ "$mode" == offsite && -n "${BACKUP_PING_URL:-}" ]]; then
        curl -fsS --max-time 8 --retry 2 "$BACKUP_PING_URL$1" >/dev/null || true
    fi
}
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

backup_id=$(openssl rand -hex 4)
bash scripts/prod-compose.sh exec -T mysql sh -ec '
    export MYSQL_PWD="$MYSQL_PASSWORD"
    exec mysqldump --protocol=socket --socket=/tmp/mysql.sock --user="$MYSQL_USER" \
      --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF \
      --skip-lock-tables --hex-blob "$MYSQL_DATABASE"
' | gzip -c | age -r "$AGE_RECIPIENT" -o "$temp/db.sql.gz.age"

if [[ "$mode" == --local ]]; then
    age -d -i "$identity" "$temp/db.sql.gz.age" | gzip -t
    destination="$backup_dir/db-$(date -u +%Y%m%dT%H%M%S)-$backup_id.sql.gz.age"
    mv -- "$temp/db.sql.gz.age" "$destination"
    printf '%s\n' "$destination"
    exit 0
fi

object="websec/mysql/$(date -u +%Y/%m/%d)/db-$(date -u +%H%M%S)-$backup_id.sql.gz.age"
aws --endpoint-url "$AWS_ENDPOINT_URL" s3 cp "$temp/db.sql.gz.age" "s3://$S3_BUCKET/$object" --only-show-errors
uploaded=$(aws --endpoint-url "$AWS_ENDPOINT_URL" s3api head-object \
    --bucket "$S3_BUCKET" --key "$object" --query ContentLength --output text)
[[ "$uploaded" == "$(wc -c < "$temp/db.sql.gz.age" | tr -d ' ')" ]]
printf '%s\n' "s3://$S3_BUCKET/$object"
notify ""
