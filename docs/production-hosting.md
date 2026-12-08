# WebSec CTF production hosting on Ubuntu 24.04

This deployment keeps React, Vite, NestJS, Prisma, MySQL 8.4, Redis 7.4, Nginx, and Docker Compose. It assumes a dedicated 4 vCPU / 8 GB VPS, an IPv4 origin, a proxied Cloudflare DNS record, and a separate operator account. Cloudflare can serve IPv6 visitors while the origin uses IPv4.

For a public Ubuntu VM with DNS-only hosting and Let's Encrypt at Nginx, use the [direct VM hosting guide](direct-vm-hosting.md).

**Public launch scope.** The catalog, accounts, Cryptography archives, scoring, and learning features are available. Integrated web labs and their flag submissions are disabled in production while their target code shares the API process. The full roadmap still displays those labs, so players can reach Cryptography directly through Challenges and the Knowledge Library while the final all-category milestone awaits Phase 2. Production password recovery is operator-assisted until an email delivery integration replaces the development reset flow. The VPS is a single point of failure. Blue-green releases cover compatible application changes. Kernel, MySQL, Redis, and edge upgrades still need maintenance planning.

![WebSec CTF hosting architecture showing Cloudflare, the Ubuntu origin, Docker networks, encrypted offsite backups, and the planned target VPS](websec-ctf-hosting-architecture.png)

The blueprint shows the hosting design. The Mermaid diagram identifies the exact network attachments and the single MySQL instance.

```mermaid
flowchart LR
    player["Players · HTTPS :443"] --> cf["Cloudflare DNS proxy · WAF"]
    ops["Operator IP · SSH :22"] --> ssh["Ubuntu SSH"]
    cf -->|"Origin :443 · Full (Strict)"| origin
    cf -->|"Origin :80 · redirect / ACME"| origin
    subgraph vps["Ubuntu VPS · Docker"]
        origin["Provider firewall + DOCKER-USER"] --> edge["Edge Nginx :8080/:8443 · websec-edge-net"]
        subgraph app["websec-app-net · internal"]
            edge --> ui["Static Nginx :8080 · blue/green"]
            edge --> api["NestJS :3000 · blue/green"]
        end
        subgraph data["websec-data-net · internal"]
            api --> mysql["MySQL :3306"]
            api --> redis["Redis :6379"]
            migrator["One-shot Prisma migrator"] --> mysql
        end
        mysql --> backup["Host backup job · gzip + age"]
        sandbox["websec-challenge-net · reserved/internal"]
    end
    backup -->|"TLS :443 · encrypted object"| r2["Private Cloudflare R2 / S3"]
    cf -. "Phase 2 · separate hostname" .-> worker["Separate target VPS · isolated lab containers"]
```

## Automated first deployment

On your dedicated Ubuntu 24.04 VPS, prepare the deployment user and key-only SSH, clone this repository, and configure the proxied Cloudflare A record and VPS provider firewall. Use one of the following commands from the checkout as the deployment user. The script uses sudo for host changes and can install Docker and its prerequisites on a fresh VPS.

```bash
# Obtain a Let's Encrypt certificate using the Cloudflare-proxied HTTP webroot.
bash scripts/bootstrap-prod.sh --install-deps \
  --domain ctf.example.com --tls certbot --email operator@example.com

# Or install the Cloudflare Origin CA certificate and private key you already issued.
bash scripts/bootstrap-prod.sh --install-deps \
  --domain ctf.example.com --tls origin \
  --cert /root/websec-origin.pem --key /root/websec-origin.key
```

Choose one TLS mode. Use Cloudflare **Full (strict)** for the public site. For Certbot, let Cloudflare pass HTTP requests to `/.well-known/acme-challenge/*` to port 80 without redirects, challenges, or caching. During initial issuance, a temporary Nginx serves only the ACME webroot. Production becomes public after the certificate is installed and the application is healthy.

The script creates a private `.env.production` if needed, installs the Docker origin firewall, verifies TLS, prepares MySQL and Redis, applies Prisma migrations, seeds the catalog, and checks the HTTPS health endpoint and Swagger block. Existing secrets are reused. An interrupted first deployment can resume with the same command and Git revision. The script refuses to adopt existing production volumes without its bootstrap state. Keep the state in `infrastructure/nginx/runtime` with the deployment directory. For later releases, follow [Monitoring and compatible blue-green releases](#6-monitoring-and-compatible-blue-green-releases).

To schedule encrypted backups, first prepare `/etc/websec/backup.env` as described in [Nightly encrypted offsite backups and recovery drills](#5-nightly-encrypted-offsite-backups-and-recovery-drills), then add `--enable-backups`. The script runs one backup before enabling the daily 02:30 systemd timer. Use either the timer or the manual cron job. Re-running a completed bootstrap verifies the site and can enable backups. Create the first administrator at `/admin/setup` with the `SETUP_SECRET` from the environment file.

The following sections document manual setup, operational checks, and recovery. [Docker installation on Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [Certbot webroot](https://eff-certbot.readthedocs.io/en/stable/using.html#webroot)

## 1. Prepare Ubuntu and restrict origin access

Keep the existing SSH session open until a second session confirms the new login. Set the VPS provider firewall before publishing any containers. Allow TCP 22 only from your current management IP or VPN. For inbound TCP 80 and 443, allow only the [Cloudflare IPv4 origin ranges](https://www.cloudflare.com/ips-v4). Omit the origin AAAA record and deny incoming IPv6 web traffic at the provider. Review both address family lists when Cloudflare changes their ranges. The repository's copies feed Nginx and the host packet filter. [Cloudflare IP range policy](https://developers.cloudflare.com/fundamentals/concepts/cloudflare-ip-addresses/)

From the initial privileged server console, create the deployment user and add your public SSH key. Replace the placeholders first.

```bash
sudo adduser deploy
sudo usermod -aG sudo deploy
sudo install -d -m 0700 -o deploy -g deploy /home/deploy/.ssh
printf '%s\n' 'ssh-ed25519 REPLACE_WITH_YOUR_PUBLIC_KEY' |
  sudo tee /home/deploy/.ssh/authorized_keys >/dev/null
sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys
sudo chmod 0600 /home/deploy/.ssh/authorized_keys
```

Open a second terminal and run `ssh deploy@YOUR_VPS_IP`. Once it succeeds, harden SSH, enable UFW, and install Fail2ban and unattended updates. Use a numeric IP or CIDR for `ADMIN_IP`.

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y ca-certificates curl git ufw fail2ban unattended-upgrades ipset age awscli jq openssl

sudo tee /etc/ssh/sshd_config.d/00-websec-hardening.conf >/dev/null <<'EOF'
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AllowUsers deploy
EOF
sudo sshd -t
sudo systemctl reload ssh.service
sudo sshd -T | grep -E '^(pubkeyauthentication|passwordauthentication|kbdinteractiveauthentication|permitrootlogin) '

ADMIN_IP=REPLACE_WITH_YOUR_ADMIN_IP
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from "$ADMIN_IP" to any port 22 proto tcp
sudo ufw enable
sudo ufw status numbered

sudo tee /etc/fail2ban/jail.d/websec-sshd.local >/dev/null <<'EOF'
[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 600
bantime = 3600
EOF
sudo systemctl enable --now fail2ban
sudo systemctl restart fail2ban
sudo fail2ban-client status sshd

sudo tee /etc/apt/apt.conf.d/20auto-upgrades >/dev/null <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
sudo systemctl enable --now apt-daily.timer apt-daily-upgrade.timer
sudo unattended-upgrade --dry-run
```

Inspect existing UFW rules and remove any broader SSH allow rule after confirming your management connection. Schedule kernel reboots. Docker's published container traffic can bypass UFW. The provider firewall and the `DOCKER-USER` chain enforce the origin policy for that traffic. [Ubuntu security updates](https://documentation.ubuntu.com/security/security-updates/) · [Docker firewall behavior](https://docs.docker.com/engine/network/packet-filtering-firewalls/)

Install Docker Engine and its Compose plugin from Docker's Ubuntu repository on the fresh VPS.

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
ARCH="$(dpkg --print-architecture)"
sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: noble
Components: stable
Architectures: $ARCH
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker deploy
```

The Docker group grants root-equivalent access. Use it only for the trusted deployment operator. Reconnect after granting group membership. On a fresh host, install these daemon log defaults. On an existing host, merge the keys into its current JSON before validating and restarting Docker.

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
```

Save the JSON to `/etc/docker/daemon.json`, then run `sudo dockerd --validate --config-file=/etc/docker/daemon.json`, `sudo systemctl restart docker`, and `docker compose version`. Compose also limits logs per service. Plan the Docker restart as maintenance once the service is live. [Docker installation](https://docs.docker.com/engine/install/ubuntu/) · [Docker iptables and original destination matching](https://docs.docker.com/engine/network/firewall-iptables/)

## 2. Prepare the checkout, environment, and firewall

Commit the deployment files along with the application changes before cloning onto the VPS. The commands below use `/srv/websec` and a protected `main` branch.

```bash
sudo install -d -o deploy -g deploy -m 0755 /srv/websec
git clone YOUR_REPOSITORY_SSH_URL /srv/websec
cd /srv/websec
umask 077
install -m 0600 .env.production.example .env.production
```

Edit `.env.production` with the real lowercase hostname and six different values from `openssl rand -hex 32`. Hex passwords can be embedded in the Prisma MySQL URI without URL encoding. Keep the same JWT secret across releases. It also protects player flag and archive material. An existing MySQL volume retains its current credentials when initialization variables change. Use a fresh production volume or rotate existing accounts explicitly before updating the file. `docker compose config --quiet` checks interpolation without displaying resolved credentials. [MySQL image initialization](https://github.com/docker-library/docs/tree/master/mysql) · [Docker Compose environment variables](https://docs.docker.com/compose/how-tos/environment-variables/)

```bash
bash scripts/prod-compose.sh --profile green --profile ops config --quiet
bash scripts/prod-route.sh blue

PUBLIC_IF="$(ip -4 route show default | awk 'NR==1 {print $5}')"
sudo bash scripts/cloudflare-origin-firewall.sh "$PUBLIC_IF"

sudo tee /etc/systemd/system/websec-origin-firewall.service >/dev/null <<EOF
[Unit]
Description=Cloudflare origin policy for WebSec published Docker ports
Requires=docker.service
Wants=network-online.target
After=docker.service network-online.target
PartOf=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/bash /srv/websec/scripts/cloudflare-origin-firewall.sh $PUBLIC_IF

[Install]
WantedBy=docker.service
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now websec-origin-firewall.service
sudo iptables -w -S DOCKER-USER
```

The edge additionally checks the real TCP peer against the same Cloudflare range list before trusting `CF-Connecting-IP`. It replaces `X-Forwarded-For` and `X-Real-IP` before sending traffic to NestJS. Nest trusts only the edge's fixed private IP. Keep the app network subnet and that address aligned if your VPS uses an overlapping subnet. When Cloudflare changes its ranges, update the provider firewall, refresh the host rule, and recreate the edge so it regenerates its allowlists. [Express proxy trust](https://expressjs.com/en/guide/behind-proxies/) · [Cloudflare headers and origin connections](https://developers.cloudflare.com/dns/proxy-status/use-cases/)

## 3. Bring up the data tier and prepare TLS

```bash
cd /srv/websec
bash scripts/prod-compose.sh up -d --wait --wait-timeout 180 mysql redis
export WEBSEC_RELEASE="$(git rev-parse --short=12 HEAD)"
bash scripts/prod-compose.sh build backend frontend migrate
bash scripts/prod-compose.sh run --rm --no-deps migrate
bash scripts/prod-compose.sh run --rm --no-deps migrate node dist/prisma/seed.js
bash scripts/prod-compose.sh up -d --no-deps --wait --wait-timeout 150 backend frontend
bash scripts/prod-compose.sh cp frontend:/usr/share/nginx/html/assets/. infrastructure/nginx/runtime/assets/
install -d -m 0755 infrastructure/certbot/www
```

The production entrypoint runs NestJS only. The explicit catalog seed skips the development accounts. Use a freshly migrated production database. If importing a local database, disable or rotate known demonstration credentials and revoke their existing sessions before exposing it. Check migration history on a staging copy first if the database was previously managed with `prisma db push`. Prisma deploy applies recorded migrations and has a different role from schema drift inspection. [Prisma production migrations](https://www.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production)

Create the proxied Cloudflare A record for the platform. Set SSL/TLS to **Full (strict)** after putting a usable origin certificate in place. Enable the available managed WAF rules and keep the API, especially `/api/v1/auth/*`, `/api/v1/labs/*`, and `/api/v1/crypto-labs/*`, out of Cloudflare cache. Review WAF logs after normal player traffic. Serve a managed edge certificate for the hostname.

### Option A · Cloudflare Origin CA

In **SSL/TLS → Origin Server**, create an Origin CA certificate scoped to the exact hostname with the validity you want, up to the offered 15 years. Save the certificate and key on the origin using restrictive permissions. The certificate works between Cloudflare and Nginx. Renew it before expiry and rotate it sooner if the key is exposed. Monitor both edge and origin expiry.

```bash
cd /srv/websec
sudo bash scripts/install-origin-cert.sh /root/websec-origin.pem /root/websec-origin.key
bash scripts/prod-compose.sh up -d --no-deps --wait nginx
bash scripts/prod-compose.sh exec -T nginx nginx -t
```

Set **Full (strict)** and verify from a client outside the VPS. Consider dedicated per-hostname Authenticated Origin Pulls for origin authentication beyond Cloudflare's shared IP ranges. Configure Cloudflare's client certificate and stage its issuing CA separately before enabling the two annotated Nginx directives. The Origin CA server certificate and the client authentication CA serve different purposes. [Origin CA](https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/) · [Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) · [Authenticated Origin Pulls](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/)

### Option B · Let's Encrypt using Certbot webroot

Keep the Cloudflare record proxied and keep both firewalls restricted to Cloudflare. Let HTTP requests to `/.well-known/acme-challenge/*` pass through Cloudflare to port 80 without a redirect, challenge, or cache rule interfering. Use the Nginx redirect for all other HTTP requests. This uses Certbot's webroot authenticator with Nginx serving HTTP while Certbot runs. It does not require Certbot to bind a second listener.

On a first install, stage a two-day bootstrap certificate so Nginx can listen while Certbot validates the HTTP webroot. Full (strict) HTTPS will work once the real certificate is installed.

```bash
cd /srv/websec
DOMAIN="$(sed -n 's/^CTF_DOMAIN=//p' .env.production)"
sudo apt install -y certbot
sudo install -d -m 0700 /root/websec-cert-bootstrap
sudo openssl req -x509 -newkey rsa:2048 -nodes -days 2 \
  -subj "/CN=$DOMAIN" -addext "subjectAltName=DNS:$DOMAIN" \
  -keyout /root/websec-cert-bootstrap/privkey.pem \
  -out /root/websec-cert-bootstrap/fullchain.pem
sudo bash scripts/install-origin-cert.sh /root/websec-cert-bootstrap/fullchain.pem /root/websec-cert-bootstrap/privkey.pem
bash scripts/prod-compose.sh up -d --no-deps --wait nginx

sudo certbot certonly --webroot -w /srv/websec/infrastructure/certbot/www \
  -d "$DOMAIN" --cert-name "$DOMAIN" --agree-tos --email YOUR_CERT_EMAIL --non-interactive
sudo bash scripts/install-origin-cert.sh "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" "/etc/letsencrypt/live/$DOMAIN/privkey.pem"

sudo install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
sudo tee /etc/letsencrypt/renewal-hooks/deploy/50-websec >/dev/null <<'EOF'
#!/bin/sh
set -eu
domain=$(sed -n 's/^CTF_DOMAIN=//p' /srv/websec/.env.production)
[ "${RENEWED_LINEAGE:-}" = "/etc/letsencrypt/live/$domain" ] || exit 0
exec /bin/bash /srv/websec/scripts/install-origin-cert.sh \
  "$RENEWED_LINEAGE/fullchain.pem" "$RENEWED_LINEAGE/privkey.pem"
EOF
sudo chmod 0755 /etc/letsencrypt/renewal-hooks/deploy/50-websec
sudo systemctl enable --now certbot.timer
sudo certbot renew --cert-name "$DOMAIN" --dry-run --run-deploy-hooks
```

If the provider or Cloudflare configuration prevents the HTTP validation path, restore that narrow exception or switch to DNS-01 with a scoped Cloudflare token. Keep Full (strict) for normal traffic. [Certbot webroot and deploy hooks](https://eff-certbot.readthedocs.io/en/stable/using.html)

## 4. Verify first launch

```bash
cd /srv/websec
DOMAIN="$(sed -n 's/^CTF_DOMAIN=//p' .env.production)"
bash scripts/prod-compose.sh ps
curl -fsS "https://$DOMAIN/api/v1/health" | jq -e '.data.status == "ok"'
curl -sSI "http://$DOMAIN/"
curl -sSI "https://$DOMAIN/"
curl -sS -o /dev/null -w '%{http_code}\n' "https://$DOMAIN/api/v1/docs"
bash scripts/prod-compose.sh exec -T nginx nginx -t
```

1. Expect HTTP to redirect to HTTPS, Swagger to return 404, and health to fail with 503 when a required dependency is disconnected. Check that only edge publishes ports. From an authorized external management machine, confirm direct origin web traffic fails even if it supplies the correct hostname.
2. Open `https://YOUR_DOMAIN/admin/setup` with the setup secret and create your own administrator before announcing the site. Validate admin pages and normal player registration separately. Check the auth cookies for `Secure`, `HttpOnly`, and the absence of a parent `Domain`.
3. In a normal browser, check sign-in, fonts, images, and the console for CSP errors. The policy permits same-origin scripts and API connections, React inline styles, and the Google Fonts hosts used by the frontend. Features that embed content from other origins require their own policy review.
4. Start a Cryptography instance, download an archive artifact, stop it, and verify score and learning updates with a dedicated test player. The app should show an unavailable message on integrated web lab pages. Inspect backend and edge logs for unexpected 5xx responses.
5. For public setup, enable alerting for origin availability, certificate expiry, host disk space, memory pressure, recurring container failure, and backup age. Keep SSH access to the console independent of Cloudflare.

## 5. Nightly encrypted offsite backups and recovery drills

Create a private R2 bucket and a bucket-scoped object read/write credential. Set lifecycle retention based on event and recovery requirements. Run `age-keygen -o websec-recovery.agekey` on the recovery machine and keep that private file in protected offline storage. Copy only its `age1...` public recipient to the VPS. Preserve the production environment secrets separately from the SQL dump. Restoring archive data without its original JWT key can invalidate in-flight Cryptography archives. [R2 S3 API credentials](https://developers.cloudflare.com/r2/get-started/s3/) · [MySQL consistent dumps and required privileges](https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html)

```bash
sudo install -d -m 0750 -o root -g deploy /etc/websec
sudo install -m 0600 -o deploy -g deploy /dev/null /etc/websec/backup.env
```

Fill `/etc/websec/backup.env` as the deploy user. Use a bucket-scoped token and keep the Healthchecks.io URL private.

```dotenv
S3_BUCKET=websec-private-backups
AWS_ENDPOINT_URL=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
AWS_DEFAULT_REGION=auto
AWS_ACCESS_KEY_ID=REPLACE_ME
AWS_SECRET_ACCESS_KEY=REPLACE_ME
AGE_RECIPIENT=age1REPLACE_ME
BACKUP_PING_URL=https://hc-ping.com/REPLACE_WITH_CHECK_UUID
```

Run `bash /srv/websec/scripts/backup-prod.sh` once. The script streams an InnoDB snapshot through gzip and age, uploads ciphertext only, and checks the uploaded byte length. It uses the application's database account restricted to its schema. For a tighter split, provision a dedicated backup account with read, view, and trigger privileges and use it in the script. Schedule DDL outside the dump window.

Set a daily Healthchecks.io check with a grace period longer than a normal dump. Create an operator crontab with `crontab -e` and add the following line. Cron uses the VPS time zone.

```cron
30 2 * * * /bin/bash /srv/websec/scripts/backup-prod.sh >> /srv/websec/infrastructure/nginx/runtime/backup.log 2>&1
```

Add log rotation for backup output, or use systemd journal logging for the job. Restrict access to the R2 API token. Prefer a separate read-only credential on the recovery machine. If you need deletion resistance, configure and verify bucket retention under a separate credential with control-plane access.

On the recovery machine, fetch an actual upload and test decrypting, restoring, and querying it:

```bash
export AWS_ENDPOINT_URL=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
export AWS_DEFAULT_REGION=auto
aws --endpoint-url "$AWS_ENDPOINT_URL" s3 cp 's3://websec-private-backups/websec/mysql/REPLACE_WITH_OBJECT_KEY' ./restore.sql.gz.age
bash scripts/restore-drill.sh ./restore.sql.gz.age ./websec-recovery.agekey
```

The drill uses a disposable MySQL 8.4 container without host ports or network access. Compare reported table counts with the backup's known baseline and record the elapsed recovery time. Test a full restore to an isolated staging stack before the competition. A nightly dump implies up to approximately 24 hours of data loss between successful snapshots. Enable and offload MySQL binary logs separately if the event requires point-in-time recovery. Redis is treated as a rebuildable cache.

## 6. Monitoring and compatible blue-green releases

Use Uptime Kuma on another host, or a managed HTTPS monitor, to check `https://YOUR_DOMAIN/api/v1/health` every minute. Check the JSON status and retain alerts for degraded responses and certificate expiry. Check the origin certificate from its file as well because Cloudflare's public certificate is separate. For example, the following detects an origin certificate with less than 30 days remaining.

```bash
sudo openssl x509 -in /srv/websec/infrastructure/certbot/conf/origin/fullchain.pem \
  -noout -checkend 2592000
bash /srv/websec/scripts/prod-compose.sh ps
bash /srv/websec/scripts/prod-compose.sh logs --since 15m nginx
```

Docker restarts a crashed foreground process through its restart policy. A failed health check marks a service unhealthy and should trigger an alert. Restart only the affected service after checking its logs and dependencies. Keep a monitor outside the VPS so host failures are visible.

For a routine release, review Git changes and apply the migration to a staging copy first. Use expand/contract migrations so both API versions can read and write the expanded schema during rollout. Confirm the previous application remains compatible with the new schema. Tag approved commits, review image digests, and freeze runtime dependencies around the event.

```bash
cd /srv/websec
bash scripts/deploy-prod.sh --compatible-migrations
```

The release script locks concurrent deployments, requires a clean `main`, fast-forwards Git, builds the inactive app pair, takes an offsite backup, runs one migrator, checks the candidate, preserves hashed assets, and gracefully reloads the edge. If verification fails after the switch, it routes requests back to the previous pair. Keep both pairs until the release is accepted and keep recent asset files for older browser tabs. Application rollback does not roll back data mutations or migration history. Back up and schedule a maintenance window for incompatible database changes, edge config changes requiring image recreation, or host upgrades. Apply database and Redis upgrades separately from the app rollout. For a planned manual application rollback, select the healthy previous color:

```bash
# Use blue or green according to the last verified release.
bash scripts/prod-route.sh blue
bash scripts/prod-compose.sh exec -T nginx nginx -t
bash scripts/prod-compose.sh exec -T nginx nginx -s reload
```

Before retiring older assets or images, review disk usage and rollback retention. Both app colors use the same database and Redis. NestJS rate limits are process-local. Keep Cloudflare and edge limits in place during cutovers and centralize application rate-limit storage before adding load-balanced replicas. The release script does not seed catalog changes automatically.

## 7. Phase 2 · isolate web targets

The HTTP header inspection exercise runs on a single production VM by default. It uses the existing player session and MySQL database. A separate worker remains available for deployments with a dedicated lab host. See the [hosted header lab setup](hosted-header-lab.md). The SSTI entry also has a built-in template security review. Players identify the unsafe rendering step in a fixed code sample and choose a repair to earn their session flag. Use the Playable filter in the Challenges catalog to find active exercises. The other 71 seeded web challenges use downloadable audit cases with two controls to evaluate. Start an instance, open its workspace, download audit-records.json, answer the checkpoint, and submit the returned flag.

Use `targets.yourdomain.com` as a distinct ingress hostname on a separate VPS or disposable VM. For a stronger browser security boundary, put targets on a separate registrable domain. An origin under the same registrable domain is cross-origin yet can still be same-site for browser controls. Keep platform cookies host-only and use `__Host-` cookie names when migrating the session format. Keep platform CORS restricted to its own origin and enforce CSRF protections on platform state changes. A separate host protects the platform from target-container kernel escape paths more effectively than a bridge network on a shared kernel.

1. The platform authenticates the player and requests an instance from a separate control service over a narrowly allowed authenticated channel. The gateway on the target host validates a short-lived token scoped to the instance. It accepts the target credential alone and drops the platform's `Cookie`, authorization, and forwarded identity headers. Keep token material out of query strings, referrers, and access logs. Give the platform and lab gateway different signing keys.
2. The target gateway routes an opaque instance ID to an active container from a controlled inventory. Only this gateway is public. Keep the gateway out of `websec-app-net` and `websec-data-net`, and grant it neither platform SQL credentials nor cloud IAM access. Never attach vulnerable targets to a platform bridge or present a direct public container port.
3. On the worker host, give each instance an internal bridge that connects it only to the gateway. Enforce default-deny outbound networking at the worker firewall and provider network and apply equivalent IPv4 and IPv6 rules. Block target-initiated traffic to RFC 1918 networks, link-local addresses including `169.254.169.254`, host interfaces, CGNAT space, IPv6 ULA and link-local ranges, and the wider internet. Limit internal DNS to the gateway's required names and block external resolution. Ensure DNS and a second network cannot reintroduce egress.
4. Run prebuilt, allowlisted lab images under an unprivileged UID. Use resource limits, standard seccomp plus AppArmor, an expiring instance lifecycle, per-instance rate limits, and disposable content. The worker orchestrator remains on a protected management plane. Mount no host directories, cloud credentials, or Docker socket in a lab container. If a scenario needs elevated capabilities or executes untrusted code, use stronger per-instance VM isolation rather than granting privileges to the container.
5. Before enabling public web labs, verify ingress through the gateway, cookie separation, no access to platform or host services, no new outbound connections, isolated concurrent instances, and expiry cleanup. Run the checks after every network policy or image change.

Illustrative worker-side Compose policy for an existing reviewed lab image. The worker orchestrator must pair this with per-instance networks and the host egress policy above.

```yaml
services:
  target:
    image: registry.example/approved-lab@sha256:REPLACE_WITH_REVIEWED_DIGEST
    user: "10001:10001"
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    tmpfs: ["/tmp:rw,noexec,nosuid,nodev,size=32m,mode=1777"]
    cpus: "0.25"
    mem_limit: 256m
    pids_limit: 64
    networks: [instance]
networks:
  instance:
    internal: true
```

## Configuration files

The full Compose, Nginx, and shell files are ready to copy from the repository. The Nginx server block is rendered with the domain from the production environment. The runtime routing file and certificates are generated on the VPS.

| Purpose | File |
| --- | --- |
| Automated first deployment and ACME-only listener | [bootstrap-prod.sh](../scripts/bootstrap-prod.sh), [acme-bootstrap.conf](../infrastructure/nginx/acme-bootstrap.conf) |
| Production services, resource limits, and networks | [docker-compose.prod.yml](../docker-compose.prod.yml) |
| Production variables | [.env.production.example](../.env.production.example) |
| Edge main config and virtual hosts | [nginx.conf](../infrastructure/nginx/nginx.conf), [default.conf](../infrastructure/nginx/conf.d/default.conf) |
| Origin proxy allowlist and host firewall | [cloudflare-cidrs.txt](../infrastructure/nginx/cloudflare-cidrs.txt), [cloudflare-origin-firewall.sh](../scripts/cloudflare-origin-firewall.sh) |
| Certificate deployment and reload | [install-origin-cert.sh](../scripts/install-origin-cert.sh) |
| Backup and restore | [backup-prod.sh](../scripts/backup-prod.sh), [restore-drill.sh](../scripts/restore-drill.sh) |
| Deployment and route switch | [deploy-prod.sh](../scripts/deploy-prod.sh), [prod-route.sh](../scripts/prod-route.sh) |

## Architecture illustration prompts

<details>
<summary>Prompts used with the built-in ImageGen tool</summary>

```text
Create a widescreen landscape infographic-diagram titled “WebSec CTF Hosting Architecture”. Make it an engineering diagram that could go on one presentation slide and read clearly when zoomed to a laptop screen. Match a clean off-white technical blueprint style: subtle isometric grid, fine cobalt outlines, bold deep navy typography, and small original isometric 3D device and server illustrations. Use blue solid arrows for HTTPS and app traffic, a distinct teal arrow for encrypted backups, and dashed slate links for the future target plane. Keep all labels exact, large enough to read, and arranged on flat 2D panels with generous whitespace. The diagram, not the illustrations, is the focal point.

Top public route laid out left to right:
“Players” → “Cloudflare” (subline “DNS proxy • WAF • DDoS protection”) → “Origin firewall” (subline “Provider ACL + DOCKER-USER”) → “Edge Nginx”.
Label the connection between Cloudflare and the origin “443 TLS • Full (Strict)”. Add a small edge note “80 redirect / ACME”. Label Edge Nginx “80 → 8080  |  443 → 8443”. Edge is the only container with public host ports. Place the origin firewall and edge at the left edge of the large platform enclosure. A separate simple arrow “Operator IP” → “SSH :22” enters the Ubuntu host, with no arrow from SSH through Cloudflare and no SSH line to Docker services. An external small “Uptime monitor” node sends a line to Cloudflare labelled “GET /api/v1/health”.

The main large enclosure is labelled “Ubuntu 24.04 VPS” and “Docker Compose • 4 vCPU / 8 GB RAM”. Divide it into distinct named network sections:
1. “websec-edge-net” contains Edge Nginx. Small caption “TLS • real client IP • rate limits”.
2. “websec-app-net • internal” contains two separate application cards both connected directly FROM Edge Nginx. One says “Frontend · Nginx :8080” with “React • Vite • Tailwind” and the edge arrow label is “/”. The other says “Backend · NestJS :3000” with “Prisma • JWT” and the edge arrow label is “/api/v1”. Add a small shared caption “Blue / Green application releases”. Do not connect the frontend container to the database or to the backend; browser API requests go through the edge.
3. “websec-data-net • internal” has “MySQL 8.4 :3306” and “Redis 7.4 :6379”. Draw separate arrows only from the NestJS backend into MySQL and Redis. Add a compact “Prisma migrate deploy” box nearby with a short arrow into MySQL only. Put “Private • no published ports” in this section. An Nginx arrow must never touch database or Redis.

Along the bottom display recovery and planned separation as two visual areas:
- Show “MySQL” → “Nightly backup · gzip + age” → “Private R2 / S3” using the teal arrow. The backup job belongs on the platform host; the private R2 bucket is outside. Label the upload line “HTTPS · encrypted object”.
- Draw a clearly separate dashed enclosure “Phase 2 · Separate target VPS” outside the Ubuntu platform host. Connect it only to Cloudflare using a dashed line labelled “targets.yourdomain.com”. Inside show “Target gateway” → “Isolated lab containers” with a tiny one-line note “Default-deny egress • No platform DB access”. Add a small isolated annotation in the Ubuntu enclosure “websec-challenge-net reserved”; no direct route between the future lab containers and the platform data network. Include a mini legend “Solid · deployed design   Dashed · planned”.

Render as one clean professional image with fine grid lines, high contrast, ample space around names, clear arrowheads, and no logos, watermarks, extraneous nodes, invented ports, or overlapping arrows and text.
```

```text
Edit the supplied WebSec CTF blueprint infographic to correct two network boundaries and one link while preserving its landscape ratio, cobalt-on-white look, exact typography, icons, service labels, and existing layout as much as possible. First, erase the redundant Edge Nginx box at the far right of the top row. Bend the solid blue line from “Origin firewall” downward and terminate it with one clear arrowhead on the single Edge Nginx box INSIDE the Ubuntu VPS. Leave the internal Edge Nginx to Frontend and Backend flows intact. Second, put the “Private R2 / S3” bucket and its label OUTSIDE the solid Ubuntu VPS outline, in the open space to the bottom right, and have the teal “Nightly backup · gzip + age” arrow visibly cross the Ubuntu VPS boundary to reach it. That backup originates from the same MySQL service in websec-data-net. Third, the dashed phase 2 path should go from Cloudflare to the target gateway, with an arrowhead at the target gateway only. Keep the separated Phase 2 VPS, real labels and ports. Do not add any services or text. The diagram should show one Edge Nginx node, one active public flow, and R2 clearly offsite.
```

</details>

## Copy-paste configuration blocks

The repository files above are the deployment inputs. The blocks below mirror them for review and manual copying.

### infrastructure/nginx/nginx.conf

```nginx
worker_processes 1;
worker_shutdown_timeout 30s;
error_log /dev/stderr warn;
pid /tmp/nginx.pid;

events { worker_connections 2048; }

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    log_format edge '$remote_addr peer=$realip_remote_addr id=$request_id '
                    '$request_method $status bytes=$body_bytes_sent '
                    'time=$request_time upstream=$upstream_status';
    access_log /dev/stdout edge;

    include /tmp/edge-trust.conf;

    map $uri $api_cache_control {
        default "";
        ~*^/api/ "no-store";
    }

    limit_req_status 429;
    limit_req_zone $binary_remote_addr zone=api_limit:10m rate=20r/s;
    limit_req_zone $binary_remote_addr zone=auth_limit:10m rate=30r/m;
    limit_req_zone $binary_remote_addr zone=submit_limit:10m rate=10r/m;
    limit_req_zone $binary_remote_addr zone=target_limit:10m rate=5r/s;

    resolver 127.0.0.11 valid=5s ipv6=off;
    resolver_timeout 2s;
    include /etc/nginx/runtime/routes.conf;
    include /tmp/site.conf;

    server_tokens off;
    sendfile on;
    client_max_body_size 1m;
    client_header_timeout 10s;
    client_body_timeout 15s;
    send_timeout 30s;
    keepalive_timeout 25s;
    client_body_temp_path /tmp/client-body;
    proxy_temp_path /tmp/proxy;
    fastcgi_temp_path /tmp/fastcgi;
    uwsgi_temp_path /tmp/uwsgi;
    scgi_temp_path /tmp/scgi;

    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Request-ID $request_id;
    proxy_set_header CF-Connecting-IP "";
    proxy_set_header Forwarded "";
    proxy_connect_timeout 3s;
    proxy_read_timeout 30s;
    proxy_send_timeout 30s;
    proxy_hide_header X-Frame-Options;
    proxy_hide_header X-Content-Type-Options;
    proxy_hide_header Referrer-Policy;
    proxy_hide_header Content-Security-Policy;
    proxy_hide_header Cache-Control;
    ssl_protocols TLSv1.2 TLSv1.3;
}
```

### infrastructure/nginx/conf.d/default.conf

```nginx
# Rendered by edge-start.sh. Host ports 80/443 map to these unprivileged ports.
server {
    listen 8080 default_server;
    server_name _;
    return 444;
}

server {
    listen 8080;
    server_name ${CTF_DOMAIN};
    include /tmp/edge-access.conf;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot;
        default_type text/plain;
        try_files $uri =404;
    }
    location / { return 308 https://$server_name$request_uri; }
}

server {
    listen 8443 ssl default_server;
    ssl_reject_handshake on;
    return 421;
}

server {
    listen 8443 ssl;
    http2 on;
    server_name ${CTF_DOMAIN};
    ssl_certificate /etc/nginx/tls/fullchain.pem;
    ssl_certificate_key /etc/nginx/tls/privkey.pem;
    ssl_session_cache shared:origin_tls:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;
    # For dedicated Authenticated Origin Pulls, stage the client CA before enabling.
    # ssl_client_certificate /etc/nginx/tls/origin-pull-ca.pem;
    # ssl_verify_client on;

    include /tmp/edge-access.conf;
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Frame-Options DENY always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    add_header Content-Security-Policy "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'" always;
    add_header Cache-Control $api_cache_control always;

    location ~* ^/api/v1/docs(?:/|$|[-.]) { return 404; }

    location ~* ^/api/v1/auth(?:/|$) {
        limit_req zone=auth_limit burst=12 nodelay;
        proxy_pass http://backend_upstream;
    }

    location ~* ^/api/v1/(?:submissions(?:/|$)|challenges/[^/]+/submit/?$) {
        limit_req zone=submit_limit burst=6 nodelay;
        proxy_pass http://backend_upstream;
    }

    # Integrated web targets remain blocked until a separate data plane exists.
    location ~* ^/api/v1/targets(?:/|$) {
        limit_req zone=target_limit burst=10 nodelay;
        deny all;
    }

    location ~* ^/api/v1/crypto-labs(?:/|$) {
        limit_req zone=target_limit burst=25 nodelay;
        proxy_pass http://backend_upstream;
    }

    location ~* ^/api/v1(?:/|$) {
        limit_req zone=api_limit burst=40 nodelay;
        proxy_pass http://backend_upstream;
    }
    location /api/ { return 404; }

    # The deployment script retains hashed assets across cutovers.
    location /assets/ {
        root /etc/nginx/runtime;
        expires 1y;
        try_files $uri @active_assets;
    }
    location @active_assets {
        expires 1y;
        proxy_pass http://frontend_upstream;
    }

    location / {
        expires -1;
        proxy_pass http://frontend_upstream;
    }
}

server {
    listen 127.0.0.1:8081;
    access_log off;
    location = /ready { proxy_pass http://backend_upstream/api/v1/health; }
}
```

### docker-compose.prod.yml

```yaml
name: websec-production

x-hardened: &hardened
  restart: unless-stopped
  read_only: true
  cap_drop: [ALL]
  security_opt: [no-new-privileges:true]
  logging:
    driver: json-file
    options:
      max-size: "10m"
      max-file: "3"

x-database-url: &database-url "mysql://${DB_USER:?Set DB_USER}:${DB_PASSWORD:?Set DB_PASSWORD}@mysql:3306/${DB_NAME:?Set DB_NAME}"

x-backend: &backend
  <<: *hardened
  build:
    context: ./backend
    dockerfile: Dockerfile.production
    target: runtime
  user: "1000:1000"
  init: true
  tmpfs: ["/tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777"]
  environment:
    NODE_ENV: production
    APP_RELEASE: ${WEBSEC_RELEASE:-local}
    PORT: "3000"
    API_PREFIX: api/v1
    DATABASE_URL: *database-url
    REDIS_HOST: redis
    REDIS_PORT: "6379"
    REDIS_PASSWORD: ${REDIS_PASSWORD:?Set REDIS_PASSWORD}
    JWT_SECRET: ${JWT_SECRET:?Set JWT_SECRET}
    JWT_REFRESH_SECRET: ${JWT_REFRESH_SECRET:?Set JWT_REFRESH_SECRET}
    SETUP_SECRET: ${SETUP_SECRET:?Set SETUP_SECRET}
    JWT_EXPIRES_IN: ${JWT_EXPIRES_IN:-8h}
    JWT_REFRESH_EXPIRES_IN: ${JWT_REFRESH_EXPIRES_IN:-7d}
    COOKIE_SECURE: "true"
    CORS_ORIGIN: "https://${CTF_DOMAIN:?Set CTF_DOMAIN}"
    TRUST_PROXY: "172.28.42.10"
  depends_on:
    mysql: {condition: service_healthy}
    redis: {condition: service_healthy}
  networks: [websec-app-net, websec-data-net]
  healthcheck:
    test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/api/v1/health',{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
    interval: 15s
    timeout: 5s
    retries: 5
    start_period: 20s
  cpus: "1.0"
  mem_limit: 768m
  pids_limit: 128
  stop_grace_period: 30s

x-frontend: &frontend
  <<: *hardened
  build:
    context: ./frontend
    dockerfile: Dockerfile.production
    args:
      VITE_API_BASE_URL: /api/v1
      VITE_APP_NAME: WebSec CTF
  user: "101:101"
  tmpfs: ["/tmp:rw,noexec,nosuid,nodev,size=32m,mode=1777"]
  healthcheck:
    test: ["CMD", "wget", "-qO-", "http://127.0.0.1:8080/health"]
    interval: 20s
    timeout: 5s
    retries: 4
  networks: [websec-app-net]
  cpus: "0.25"
  mem_limit: 96m
  pids_limit: 48

services:
  nginx:
    <<: *hardened
    image: nginx:stable-alpine
    user: "101:101"
    # IPv4 origin only. Cloudflare can still serve end users over IPv6.
    ports: ["0.0.0.0:80:8080", "0.0.0.0:443:8443"]
    environment:
      CTF_DOMAIN: ${CTF_DOMAIN:?Set CTF_DOMAIN}
      WEBSEC_EDGE_MODE: ${WEBSEC_EDGE_MODE:-cloudflare}
    entrypoint: ["/bin/sh", "/etc/nginx/edge-start.sh"]
    tmpfs: ["/tmp:rw,noexec,nosuid,nodev,size=96m,mode=1777"]
    volumes:
      - ./infrastructure/nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./infrastructure/nginx/conf.d/default.conf:/etc/nginx/site.conf.template:ro
      - ./infrastructure/nginx/edge-start.sh:/etc/nginx/edge-start.sh:ro
      - ./infrastructure/nginx/cloudflare-cidrs.txt:/etc/nginx/cloudflare-cidrs.txt:ro
      - ./infrastructure/nginx/runtime:/etc/nginx/runtime:ro
      - ./infrastructure/certbot/conf/origin:/etc/nginx/tls:ro
      - ./infrastructure/certbot/www:/var/www/certbot:ro
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:8081/ready"]
      interval: 20s
      timeout: 5s
      retries: 4
    networks:
      websec-edge-net:
      websec-app-net:
        ipv4_address: 172.28.42.10
    cpus: "0.5"
    mem_limit: 224m
    pids_limit: 80
    stop_signal: SIGQUIT
    stop_grace_period: 35s

  frontend:
    <<: *frontend
    image: websec/frontend:${WEBSEC_RELEASE:-local}

  backend:
    <<: *backend
    image: websec/backend:${WEBSEC_RELEASE:-local}

  frontend-green:
    <<: *frontend
    profiles: [green]
    image: websec/frontend:${WEBSEC_RELEASE:-local}

  backend-green:
    <<: *backend
    profiles: [green]
    image: websec/backend:${WEBSEC_RELEASE:-local}

  migrate:
    <<: *hardened
    restart: "no"
    profiles: [ops]
    image: websec/migrate:${WEBSEC_RELEASE:-local}
    build:
      context: ./backend
      dockerfile: Dockerfile.production
      target: migration
    command: ["./node_modules/.bin/prisma", "migrate", "deploy"]
    user: "1000:1000"
    tmpfs: ["/tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777"]
    environment:
      NODE_ENV: production
      DATABASE_URL: *database-url
    depends_on:
      mysql: {condition: service_healthy}
    networks: [websec-data-net]
    cpus: "0.75"
    mem_limit: 512m
    pids_limit: 96

  mysql:
    <<: *hardened
    image: mysql:8.4
    user: mysql
    command:
      - --socket=/tmp/mysql.sock
      - --pid-file=/tmp/mysql.pid
      - --mysqlx=OFF
      - --local-infile=0
      - --innodb-buffer-pool-size=1G
      - --max-connections=100
    environment:
      MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD:?Set DB_ROOT_PASSWORD}
      MYSQL_ROOT_HOST: localhost
      MYSQL_DATABASE: ${DB_NAME:?Set DB_NAME}
      MYSQL_USER: ${DB_USER:?Set DB_USER}
      MYSQL_PASSWORD: ${DB_PASSWORD:?Set DB_PASSWORD}
    volumes: [mysql_prod_data:/var/lib/mysql]
    tmpfs: ["/tmp:rw,noexec,nosuid,nodev,size=256m,mode=1777"]
    networks: [websec-data-net]
    healthcheck:
      # TCP avoids reporting healthy during socket-only initialization.
      test: ["CMD-SHELL", "MYSQL_PWD=\"$$MYSQL_PASSWORD\" mysql -h 127.0.0.1 -u \"$$MYSQL_USER\" \"$$MYSQL_DATABASE\" -Ne 'SELECT 1' >/dev/null"]
      interval: 10s
      timeout: 5s
      retries: 8
      start_period: 45s
    cpus: "1.5"
    mem_limit: 2560m
    pids_limit: 256
    stop_grace_period: 90s

  redis:
    <<: *hardened
    image: redis:7.4-alpine
    user: redis
    entrypoint: ["/bin/sh", "-ec"]
    command:
      - |
        case "$$REDIS_PASSWORD" in ''|*[!0-9a-fA-F]*) exit 1;; esac
        umask 077
        printf 'requirepass %s\ndir /data\nmaxmemory 128mb\nmaxmemory-policy allkeys-lru\nappendonly no\nsave ""\n' "$$REDIS_PASSWORD" > /tmp/redis.conf
        exec redis-server /tmp/redis.conf
    environment:
      REDIS_PASSWORD: ${REDIS_PASSWORD:?Set REDIS_PASSWORD}
    tmpfs: ["/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777"]
    volumes: [redis_prod_data:/data]
    networks: [websec-data-net]
    healthcheck:
      test: ["CMD-SHELL", "REDISCLI_AUTH=\"$$REDIS_PASSWORD\" redis-cli ping | grep -qx PONG"]
      interval: 10s
      timeout: 4s
      retries: 5
    cpus: "0.25"
    mem_limit: 256m
    pids_limit: 64

networks:
  websec-edge-net:
    name: websec-edge-net
    driver: bridge
  websec-app-net:
    name: websec-app-net
    driver: bridge
    internal: true
    ipam:
      config:
        - subnet: 172.28.42.0/24
  websec-data-net:
    name: websec-data-net
    driver: bridge
    internal: true
  websec-challenge-net:
    name: websec-challenge-net
    driver: bridge
    internal: true

volumes:
  mysql_prod_data:
    name: websec_mysql_prod_data
  redis_prod_data:
    name: websec_redis_prod_data
```

### .env.production.example

```dotenv
# Copy to .env.production, chmod 600, and fill all blank values.
# Generate six different values with: openssl rand -hex 32
CTF_DOMAIN=ctf.yourdomain.com
# Set direct for a public VM without a reverse proxy in front of Nginx.
WEBSEC_EDGE_MODE=cloudflare
JWT_SECRET=
JWT_REFRESH_SECRET=
SETUP_SECRET=
DB_PASSWORD=
DB_ROOT_PASSWORD=
REDIS_PASSWORD=
DB_NAME=websec_ctf
DB_USER=websec_app
JWT_EXPIRES_IN=8h
JWT_REFRESH_EXPIRES_IN=7d
```

### scripts/backup-prod.sh

```bash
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
```
