#!/usr/bin/env bash
set -Eeuo pipefail

archive="${1:?Site archive is required}"
revision="${2:?Git revision is required}"
[[ "$revision" =~ ^[0-9a-f]{40}$ ]] || exit 1
domain=tudonoverde.com.br
config=/etc/nginx/sites-enabled/tudonoverde.com.br.conf
base=/var/www/tudonoverde-site
release="$base/releases/$revision"
backup="/var/backups/tudonoverde-site/$(date -u +%Y%m%dT%H%M%SZ)-$revision"
test -f "$config"
test -f "$archive"
command -v python3 >/dev/null
nginx -t

fetch_local() {
    curl --fail --silent --show-error --resolve "$1:443:127.0.0.1" "https://$1$2"
}
platform_before="$(fetch_local "$domain" /platform | sha256sum | cut -d' ' -f1)"
atos_before="$(fetch_local atosfardamentos.com.br /login | sha256sum | cut -d' ' -f1)"
pd_before="$(fetch_local pdfardamentos.com.br /login | sha256sum | cut -d' ' -f1)"

# Publish static files into their own directory. No ERP release, database or service is changed.
install -d -m 755 "$release" "$backup"
tar -xzf "$archive" -C "$release" --no-same-owner
test -s "$release/index.html"
test -s "$release/site-assets/manrope-latin.woff2"
grep -q 'Sua confecção organizada' "$release/index.html"
find "$release" -type d -exec chmod 755 {} +
find "$release" -type f -exec chmod 644 {} +
cp -pL "$config" "$backup/nginx.conf"
previous="$(readlink "$base/current" || true)"
printf '%s\n' "$previous" > "$backup/previous-release.txt"

rollback() {
    echo 'Restoring the prior Tudo no Verde route configuration.' >&2
    cp -p "$backup/nginx.conf" "$config"
    if test -n "$previous"; then
        ln -sfn "$previous" "$base/current.rollback"
        mv -Tf "$base/current.rollback" "$base/current"
    fi
    nginx -t && systemctl reload nginx
}
trap 'echo "Deployment failed at line $LINENO: $BASH_COMMAND" >&2; rollback' ERR

python3 - "$config" <<'PY'
import pathlib
import re
import sys

path = pathlib.Path(sys.argv[1])
text = path.read_text()
if not re.search(r'server_name\s+tudonoverde\.com\.br\s*;', text):
    raise SystemExit('Unexpected virtual host; nothing changed.')
marker = '# Tudo no Verde institutional site'
if marker not in text:
    pattern = r'location\s*=\s*/\s*\{\s*return\s+302\s+/platform\s*;\s*\}'
    replacement = r'''# Tudo no Verde institutional site
    location = / {
        root /var/www/tudonoverde-site/current;
        try_files /index.html =404;
        add_header Cache-Control "no-cache" always;
    }
    location ~ ^/(styles\.css|app\.js|config\.js|favicon\.svg)$ {
        root /var/www/tudonoverde-site/current;
        try_files $uri =404;
        add_header Cache-Control "no-cache" always;
    }
    location ^~ /site-assets/ {
        root /var/www/tudonoverde-site/current;
        try_files $uri =404;
    }'''
    updated, count = re.subn(pattern, lambda _: replacement, text)
    if count != 1:
        raise SystemExit('Expected exactly one root redirect; nothing changed.')
    path.write_text(updated)
PY

ln -sfn "$release" "$base/current.next"
mv -Tf "$base/current.next" "$base/current"
nginx -t
systemctl reload nginx

# A graceful reload can briefly answer with a previous worker's redirect.
homepage_ready=false
for attempt in $(seq 1 10); do
    if fetch_local "$domain" / | grep 'Sua confecção organizada' >/dev/null; then
        homepage_ready=true
        break
    fi
    sleep 1
done
test "$homepage_ready" = true
fetch_local "$domain" /styles.css >/dev/null
fetch_local "$domain" /app.js >/dev/null
fetch_local "$domain" /config.js >/dev/null
fetch_local "$domain" /site-assets/manrope-latin.woff2 >/dev/null
test "$platform_before" = "$(fetch_local "$domain" /platform | sha256sum | cut -d' ' -f1)"
test "$atos_before" = "$(fetch_local atosfardamentos.com.br /login | sha256sum | cut -d' ' -f1)"
test "$pd_before" = "$(fetch_local pdfardamentos.com.br /login | sha256sum | cut -d' ' -f1)"
test "$(curl --silent --show-error --resolve "$domain:443:127.0.0.1" -o /dev/null -w '%{http_code}' "https://$domain/api/platform/companies")" = 401
trap - ERR
echo "Published https://$domain/; /platform and the Atos/PD login pages are unchanged."
echo "Static release: $revision"
