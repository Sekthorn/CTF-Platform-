# Host the HTTP header inspection lab

## Single platform VM

With the standard production settings, **HTTP/2 & Request Header Semantics Inspection** runs on the platform VM. Leave `LAB_PUBLIC_ORIGIN`, `LAB_CONTROL_ORIGIN`, and `LAB_CONTROL_KEY` unset. After deploying the release, sign in as a player, start the instance, and open its URL. Open the browser Network tab and reload the inspection page. Its document response carries the `X-Foundations-Trace` header. Submit that value in the challenge workspace.

The session uses the existing lab instance table. Opening its link requires the player's login. Stopping the session or reaching its deadline revokes the link and its flag. Starting again creates a fresh link and flag.

## Optional separate worker VM

The first hosted web lab supports `http2-header-semantics-lab`. Each start creates or resumes a 20-minute player session on the worker. Stop and expiry revoke both the diagnostic response and its random flag. Cryptography uses its existing platform service. The SSTI template review runs on the platform VM. The other seeded web exercises use the archive workspace for downloadable audit cases and per-session checkpoints.

This configuration uses two VMs, Docker Compose and an existing HTTPS virtual host on the worker. The platform backend reaches the worker's private control listener over an SSH forward. The worker stores its sessions in a dedicated SQLite volume. The worker receives an opaque player ID and has no platform database credentials. Students access a read-only HTTP response inspection exercise.

## Worker VM

1. Check out this release on the worker. In `infrastructure/lab-worker`, create a private `.env` on first setup. The command below uses a fresh control key and refuses to replace an existing file.

   ```bash
   cd infrastructure/lab-worker
   (umask 077; set -C; printf 'LAB_CONTROL_KEY=%s\n' "$(openssl rand -hex 32)" > .env)
   docker compose -f compose.yml up -d --build --wait
   curl --fail --silent http://127.0.0.1:9080/ >/dev/null
   ```

2. Configure the worker's HTTPS hostname in local DNS or the student's hosts file. Use a dedicated hostname with a TLS certificate trusted by the students' browsers, and enable HTTP/2 on its HTTPS listener. Set the following location in that virtual host. Only the inspection listener belongs on this hostname. The control listener stays on loopback at port 9081.

   ```nginx
   location / {
       proxy_pass http://127.0.0.1:9080;
       proxy_set_header Cookie "";
       proxy_set_header Authorization $http_authorization;
       proxy_set_header X-Forwarded-For "";
       proxy_set_header X-Forwarded-User "";
       proxy_hide_header Set-Cookie;
       proxy_cache off;
       add_header Strict-Transport-Security "max-age=31536000" always;
   }
   ```

   Verify the site's certificate and HTTP/2 in the student browser. If the platform is reached through a Kali SSH tunnel, arrange access to the worker hostname from Kali too.

## Platform VM

1. Configure an SSH alias named `websec-lab-worker` for the platform's `deploy` user, pointing to the actual worker SSH host and account. Verify the worker's SSH host key and configure key authentication. Scope the forwarding account's key to local forwarding to `127.0.0.1:9081` on the worker. Check connectivity as `deploy` before enabling the unit.

2. From the release checkout, install the control tunnel. Its local bind address is the gateway on the existing internal platform app bridge.

   ```bash
   sudo install -m 0644 infrastructure/lab-worker/websec-lab-tunnel.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now websec-lab-tunnel.service
   curl -s -o /dev/null -w '%{http_code}\n' http://172.28.42.1:18443/sessions
   ```

   The expected unauthenticated response is 403. Permit access to that bridge listener only from the platform backend network.

3. In the platform's private `.env.production`, set `LAB_PUBLIC_ORIGIN` to the worker's exact HTTPS origin without a trailing slash. Set `LAB_CONTROL_KEY` to the same worker key through your secret manager or another approved private channel. Keep the platform on `NODE_ENV=production`. Both blue and green backend definitions read these values when the containers are recreated.

4. Deploy the reviewed release containing the code and production Compose changes using your VM's manual blue-green release procedure. The auto-deploy script on the hosting branch flags infrastructure changes for review. This lab requires no platform database migration. The settings can be omitted on deployments that only serve Cryptography.

## Verify from a student account

Open **HTTP/2 & Request Header Semantics Inspection**, select **Start Instance**, and follow the instance link. Request the health response, inspect its diagnostic header in the Network tab, and submit that value on the platform. A correct first solve awards the existing challenge points. Refresh the workspace to check the deadline and use **Extend +15 min** to extend it.

After **Stop instance**, request the health response again in the old tab. It should return HTTP 404. Starting again issues a new session. Another student's account should be unable to open the first student's platform instance link or submit their flag.

For separate-worker deployments, check both backend settings, the tunnel service, and worker health if Start is disabled. To switch back to the built-in inspection page, clear the worker settings and recreate the backend. Stop the worker service to close its existing browser sessions immediately.
