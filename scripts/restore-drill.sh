#!/usr/bin/env bash
# Run on a recovery host with an encrypted object and its age identity file.
set -euo pipefail
umask 077
[[ $# == 2 && -f "$1" && -f "$2" ]] || {
    echo "Usage: bash scripts/restore-drill.sh backup.sql.gz.age age-identity.txt" >&2; exit 2;
}
age -d -i "$2" "$1" | gzip -t
name="websec-restore-$(openssl rand -hex 6)"
export MYSQL_ROOT_PASSWORD="$(openssl rand -hex 32)"
docker run -d --rm --name "$name" --network none --memory 2g --cpus 1.5 \
    -e MYSQL_ROOT_PASSWORD -e MYSQL_DATABASE=restore_drill mysql:8.4 >/dev/null
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT

ready=false
for attempt in {1..60}; do
    if docker exec "$name" sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -h 127.0.0.1 -uroot -Ne "SELECT 1"' >/dev/null 2>&1; then
        ready=true
        break
    fi
    sleep 2
done
[[ "$ready" == true ]]
age -d -i "$2" "$1" | gzip -dc | docker exec -i "$name" sh -ec '
    export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
    exec mysql -uroot --database=restore_drill
'
docker exec "$name" sh -ec '
    export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
    mysql -uroot --database=restore_drill -Ne "
      SELECT COUNT(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL;
      SELECT COUNT(*) FROM challenges;
      SELECT COUNT(*) FROM knowledge_lessons;
      SELECT COUNT(*) FROM users;"
'
echo "Restore drill completed in a separate, unpublished MySQL container."
