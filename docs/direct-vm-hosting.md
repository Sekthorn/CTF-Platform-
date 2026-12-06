# WebSec CTF on a VM without Cloudflare

Use the **direct edge** mode on an Ubuntu 24.04 VM. Nginx terminates public HTTPS with a Let's Encrypt certificate and sends requests to your existing Vite frontend and NestJS API. The default Compose resource limits target 4 vCPU and 8 GB RAM. The VM exposes only Nginx for web traffic. MySQL, Redis, and the API keep their private Docker networks.

![Direct VM hosting architecture for WebSec CTF, including the public Nginx edge, private app and data networks, offsite backups, and a separate planned lab VM](websec-ctf-direct-vm-architecture.png)

```mermaid
flowchart LR
    Client["Public players"] -->|"TCP 443 HTTPS<br/>TCP 80 redirect and ACME"| FW["Provider firewall<br/>or router DNAT"]
    DNS["DNS A record<br/>Public IPv4"] -. "Hostname lookup" .-> Client
    Admin["Administrator<br/>VPN, private LAN or fixed IP"] -->|"TCP 22 · SSH key"| SSH["VM SSH"]
    FW --> Guard
    subgraph VM["Dedicated Ubuntu 24.04 VM"]
        Guard["DOCKER-USER<br/>Allow published 80 and 443"] --> Edge["Nginx edge<br/>80 → 8080 · 443 → 8443"]
        Edge -->|"/"| UI["Frontend · Nginx :8080<br/>React and Vite"]
        Edge -->|"/api/v1/"| API["NestJS :3000"]
        API --> DB["MySQL :3306 · internal"]
        API --> Cache["Redis :6379 · internal"]
        DB --> Backup["Encrypted nightly backup"]
    end
    Backup -->|"HTTPS"| Storage["Private offsite S3 storage"]
    Monitor["External uptime monitor"] -->|"GET /api/v1/health"| FW
```

## 1. Choose where the VM runs

| VM location | Public network setup |
| --- | --- |
| Cloud or dedicated server | Assign a public IPv4 address to the VM or use the provider's public IPv4 mapping. Set a public firewall allowing TCP 80 and 443. Restrict SSH to a management VPN or a fixed admin IP. |
| Home or campus hypervisor | Give the VM a reserved private IPv4 address in a DMZ, VLAN, or isolated guest network. Point the domain's A record at the router's public IPv4 and DNAT only TCP 80 and 443 to the VM. Keep SSH on the management VPN or LAN. Use a router or hypervisor configuration that preserves source IP addresses. |
| Behind CGNAT with no inbound port forwarding | Use a VM with reachable public IPv4 for an internet-facing event. A VPN-only VM works for invited players. Port forwarding on your own router cannot create a publicly reachable HTTP-01 path through an upstream NAT you do not control. |

Use a DNS-only **A** record. If your DNS provider also offers a proxy, disable proxying for this hostname. This stack publishes IPv4 only, so leave the **AAAA** record unset. Choose a stable public IP before running an event. Verify public reachability from a separate network to account for routers without NAT loopback. Let's Encrypt's HTTP-01 validation needs public TCP 80. If only invited players need access, restrict access to a private VPN and plan DNS-01 or a CA trusted by those players. The automated direct deployment below uses public HTTP-01. [Let's Encrypt challenge types](https://letsencrypt.org/docs/challenge-types/)

## 2. Protect Ubuntu and the hypervisor

Create a non-root sudo deployment user and verify key-based SSH in a second terminal before disabling password login or restricting SSH. Follow the [Ubuntu host checklist](production-hosting.md#1-prepare-ubuntu-and-restrict-origin-access) for SSH, Fail2ban, patching, and log rotation, using the port policy below for direct hosting.

| Port | Who can connect |
| --- | --- |
| TCP 80 and 443 | Public internet for the platform's HTTP redirect, ACME validation, and HTTPS |
| TCP 22 | Management VPN or approved admin address only. For a VM at home, keep SSH on the LAN or VPN and leave it out of router forwarding. |
| TCP 3000, 3306, 6379 and all other app ports | No public rule or router forwarding |

Use the provider firewall or router for the public rules. In UFW, default-deny incoming traffic and allow the intended source for SSH. Keep Docker's iptables integration enabled. Published containers can bypass UFW's host `INPUT` rules, so the direct-mode bootstrap also installs a dedicated `DOCKER-USER` policy. It limits new traffic entering the Docker forwarding path on the selected interface to DNAT for original TCP ports 80 and 443. This policy assumes the VM is dedicated to WebSec and does not route traffic for other services. Protect the hypervisor's management console separately. [Docker and UFW](https://docs.docker.com/engine/network/packet-filtering-firewalls/) · [Ubuntu firewall configuration](https://documentation.ubuntu.com/server/how-to/security/firewalls/)

## 3. Deploy with the direct edge script

On the Ubuntu VM, clone or copy the committed repository. Start in its root directory and run as the deployment user. Use the real public hostname and email.

```bash
bash scripts/host-websec-vm.sh ctf.example.com operator@example.com
```

This single entry point installs dependencies, then runs [the production bootstrap](../scripts/bootstrap-prod.sh) in direct mode. It configures the edge and TLS, applies database migrations, seeds the catalog, and checks public HTTPS. Re-running it uses the same deployment state and secrets.

If the correct interface is not the one used by the VM's default IPv4 route, pass `--public-interface ens3` with its actual name. The script persists `WEBSEC_EDGE_MODE=direct` in `.env.production`. If you prepared the file by hand, set that value before running the first deployment. The script uses an ACME-only HTTP listener during first issuance, then launches the real app after installing the certificate. It installs a Certbot renewal hook to reload Nginx. It can also run and schedule encrypted backups with `--enable-backups` after [preparing a private S3-compatible bucket and backup credentials](production-hosting.md#5-nightly-encrypted-offsite-backups-and-recovery-drills). Cloudflare R2 is optional for backups. Plain AWS S3 or another compatible provider works with the corresponding endpoint and region.

Direct mode uses Nginx's **TCP peer address** for rate limiting and replaces incoming forwarding headers before sending the request to NestJS. Cloudflare's IP trust rules apply only in Cloudflare mode. Existing TLS policy, HTTPS redirect, HSTS, CSP, separate auth and flag submission rate limits, and Swagger blocking apply in both modes. [Nginx client address trust](https://nginx.org/en/docs/http/ngx_http_realip_module.html)

Use a fresh VM for this alternative. Keep an existing Cloudflare-protected deployment on its current mode while you prepare the new VM. If moving live data, take an offsite backup, rehearse a restore, and plan the DNS cutover. The first-deploy script avoids adopting an existing production database or changing a deployment's mode in place.

## 4. Verify from outside the VM's network

The bootstrap first verifies the HTTPS endpoint with the public hostname over VM loopback. The one-command launcher then checks the public DNS route, HTTP redirect, trusted HTTPS, production API health, homepage, and Swagger block. It exits with status 2 if the local deployment succeeded but the public route couldn't be verified from the VM. Routers with no NAT loopback can produce that result even when the site is reachable externally. Copy the launcher to a client with Bash and curl on a separate network and run:

```bash
bash scripts/host-websec-vm.sh --verify ctf.example.com
```

You can also run the individual checks below from that network.

```bash
DOMAIN=ctf.example.com
curl -sSI "http://$DOMAIN/"
curl -fsS "https://$DOMAIN/api/v1/health"
curl -sS -o /dev/null -w '%{http_code}\n' "https://$DOMAIN/api/v1/docs"
```

Expect a redirect, a healthy JSON response, and a 404 for Swagger. On the VM, use the commands below to check the container port mappings, firewall policy, and certificate renewal.

```bash
bash scripts/prod-compose.sh ps
sudo iptables -w -S DOCKER-USER
sudo iptables -w -S WEBSEC_VM_INGRESS
sudo certbot renew --dry-run
```

Create the first administrator at `/admin/setup` with the setup secret from `.env.production`. Test the player login and Cryptography archive workflow with a separate account. Watch edge logs during an event and verify the client address appears correctly from two different networks. If guest NAT or another hop makes every player look like one IP, preserve source addresses at that hop or move to a VM with direct public routing.

## 5. Operate with the direct-hosting limits in mind

Put an external monitor on `https://YOUR_DOMAIN/api/v1/health` and monitor disk, traffic, and backup age. A public origin's address is visible in the DNS record. Nginx protects the application from some high-rate inputs, while a volumetric flood can still exhaust a VM's upstream connection before Nginx receives it. For a public competition, choose a provider with network-level DDoS mitigation. A home internet connection exposes the same uplink used by the rest of the household or campus.

Continue using [the blue-green release procedure](production-hosting.md#6-monitoring-and-compatible-blue-green-releases). In direct mode the release script verifies the new app through Nginx on loopback with the real HTTPS hostname. Keep the external monitor running to detect public DNS, firewall, or router problems.

**Public target boundary.** Cryptography archives remain available. The integrated web targets still share the application codebase and stay blocked on the public VM. Host future vulnerable web labs behind a separate gateway on another VM, ideally on a separate host or restricted VLAN. Give them no route to the platform VM, SSH management network, MySQL, Redis, or hypervisor. Keep a separate target hostname and scoped lab credentials. [Target isolation roadmap](production-hosting.md#7-phase-2--isolate-web-targets)

## Architecture illustration prompt

<details>
<summary>Prompt used with the built-in ImageGen tool</summary>

```text
Create one polished 16:9 landscape engineering infographic for a security training platform. Title exactly “WebSec CTF · Direct VM Hosting”. Subtitle exactly “Public HTTPS • Ubuntu 24.04”. Use an off-white blueprint background with a faint isometric grid, crisp cobalt blue diagram lines, deep navy text, and small lightly shaded isometric icons. Use legible flat text on cards, clear left-to-right arrows, and generous spacing. This image is for a technical presentation. Preserve exact names and routing. Do not show a CDN, Cloudflare, logo brands, or extra services.

Composition and text:
- On the left, place a card “Players” with a browser/laptop icon. Above it put one small card “DNS A record” with the subline “Public IPv4”, using a thin dotted connector labelled “Hostname lookup” to the Players card. DNS is only a lookup. The Players card has a solid blue arrow to one card “Provider firewall or router” with the subline “TCP 80 / 443”. In the same main flow, the firewall/router connects directly to the “Nginx edge” card INSIDE the VM, with an arrow labelled “HTTPS :443”. Include the small annotation “80 · Redirect / ACME”. Keep a single Nginx edge card.
- Center, draw one outlined enclosure titled “Ubuntu 24.04 VM”, subtitle “Docker Compose · 4 vCPU / 8 GB RAM”. Keep firewall/router outside this enclosure. Put the card “Nginx edge” just inside the left edge of the VM, sublines “Let’s Encrypt TLS” and “DOCKER-USER ingress”. It is the only public Docker service. Draw two arrows from this edge: “/” to “Frontend · Nginx :8080” (subline “React · Vite · Tailwind”), then “/api/v1/” directly to “Backend · NestJS :3000” (subline “Prisma · JWT”). Enclose the two app cards together in a boundary labelled “websec-app-net · internal”. The frontend card has no connections to the data services.
- On the right half inside the VM, put a separate “websec-data-net · internal” boundary containing exactly one “MySQL 8.4 :3306” card and one “Redis 7.4 :6379” card. Draw two independent blue arrows FROM Backend to these two cards. A smaller “Prisma migrations” label or small card points to MySQL only. Print “Private ports” beneath these two data services.
- Show a small “Admin” card outside left below Players, with one independent arrow labelled “SSH :22 · VPN / LAN / admin IP” to a small “VM SSH” endpoint INSIDE the VM, below Nginx. SSH is a separate host service. The SSH arrow does not connect to Nginx or the firewall/router card.
- At lower right, show one teal flow from the same MySQL card down to a “Nightly backup” card inside the VM, subline “gzip + age”. It sends a teal arrow labelled “Encrypted HTTPS upload” across the VM boundary to the sky-blue bucket card “Private offsite S3” OUTSIDE the VM. Do not repeat the MySQL card. Make the enclosure end visibly before S3.
- Add an outside “Uptime monitor” card with a fine line labelled “GET /api/v1/health” that goes to the same provider firewall/router on the public path.
- Along the bottom, a physically separate dashed enclosure titled “Phase 2 · Separate lab VM” contains “Target gateway” and “Isolated web labs”, with small text “Planned · no platform database access”. Leave this future enclosure disconnected from the data tier and main VM. Use muted slate outline for this future box.

Only use the written labels. Avoid tiny text, decorative counters, crossing arrows, duplicate nodes, arrows running through labels, and generic marketing copy. Keep the VM boundary visually unambiguous.
```

</details>
