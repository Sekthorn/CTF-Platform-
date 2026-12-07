#!/bin/sh
set -eu
case "${CTF_DOMAIN:?Set CTF_DOMAIN}" in
    *[!A-Za-z0-9.-]*|.*|*..*|*.) echo "Invalid CTF_DOMAIN" >&2; exit 1 ;;
esac
case "${WEBSEC_EDGE_MODE:-cloudflare}" in
    cloudflare)
        awk 'NF && !/^#/ { print $1 " 1;" }' /etc/nginx/cloudflare-cidrs.txt > /tmp/cloudflare-geo.conf
        {
            awk 'NF && !/^#/ { print "set_real_ip_from " $1 ";" }' /etc/nginx/cloudflare-cidrs.txt
            echo 'real_ip_header CF-Connecting-IP;'
            echo 'real_ip_recursive off;'
            echo 'geo $realip_remote_addr $cloudflare_peer { default 0; include /tmp/cloudflare-geo.conf; }'
        } > /tmp/edge-trust.conf
        printf '%s\n' 'if ($cloudflare_peer = 0) { return 444; }' > /tmp/edge-access.conf
        ;;
    direct|private)
        if [ "$WEBSEC_EDGE_MODE" = private ] && [ "${WEBSEC_LOOPBACK_CONFIGURED:-}" != true ]; then
            echo 'Private hosting requires docker-compose.private.yml.' >&2
            exit 1
        fi
        # The TCP peer is the client. No request header can replace its address.
        : > /tmp/edge-trust.conf
        : > /tmp/edge-access.conf
        ;;
    *)
        echo "WEBSEC_EDGE_MODE must be cloudflare, direct, or private" >&2
        exit 1
        ;;
esac
envsubst '$CTF_DOMAIN' < /etc/nginx/site.conf.template > /tmp/site.conf
exec nginx -g 'daemon off;'
