#!/usr/bin/env bash
# End-to-end rehearsal of the whole kit in a THROWAWAY Ubuntu 24.04 system with
# real systemd and cgroups (systemd-nspawn), limited to 2 CPUs and 8 GB without
# swap like the production host. Workstation only: it refuses to run outside
# WSL and never contacts a server. As root in WSL, with a bundle of the commit:
#
#   git bundle create /mnt/c/<somewhere>/atm.bundle HEAD       # on Windows
#   bash deploy/production/tests/rehearsal/run.sh <bundle> <40-character sha>
#
# Nothing is installed in WSL: systemd-nspawn is unpacked next to the rootfs.
# ATM_REHEARSAL_CACHE=<dir> keeps the provisioned base system between runs.
# ATM_REHEARSAL_KEEP=1 keeps the working directory for inspection.
set -Eeuo pipefail
grep -qi microsoft /proc/sys/kernel/osrelease || { echo "WSL workstation only"; exit 2; }
[[ "$(id -u)" == 0 && "$(ps -p 1 -o comm=)" == systemd ]] || { echo "needs root and systemd in WSL"; exit 2; }
bundle="$(readlink -f "${1:?bundle}")" sha="${2:?sha}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[[ -z "$(ss -Hltn '( sport = :80 or sport = :443 or sport = :3001 or sport = :3400 or sport = :3401 or sport = :4400 or sport = :5432 or sport = :5433 or sport = :8080 or sport = :8443 )')" ]] ||
  { echo "a port the rehearsal needs is in use in WSL"; exit 2; }
work="$(mktemp -d /var/tmp/atm-rehearsal-XXXXXX)"
unit="atm-rehearsal-$$"
finish() {
  systemctl stop "$unit.service" >/dev/null 2>&1 || true
  umount -q "/run/systemd/nspawn/unix-export/$unit" 2>/dev/null || true
  if [[ "${ATM_REHEARSAL_KEEP:-0}" == 1 ]]; then echo "kept $work"; elif ! grep -q "$work" /proc/mounts; then rm -rf --one-file-system -- "$work"; fi
}
trap finish EXIT
root="$work/root"
cache="${ATM_REHEARSAL_CACHE:-}"

(cd "$work" && apt-get download systemd-container >/dev/null 2>&1 && dpkg-deb -x systemd-container_*.deb nspawn)
nspawn="$work/nspawn/usr/bin/systemd-nspawn"
"$nspawn" --version >/dev/null || { echo "systemd-nspawn does not match this systemd"; exit 2; }

if [[ -n "$cache" && -f "$cache/base.tar" ]]; then
  mkdir "$root" && tar -xpf "$cache/base.tar" -C "$root"
else
  url=https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release
  curl -fsS -o "$work/SHA256SUMS" "$url/SHA256SUMS"
  file="$(grep -oE 'ubuntu-base-24\.04[.0-9]*-base-amd64\.tar\.gz' "$work/SHA256SUMS" | sort -V | tail -1)"
  curl -fsS -o "$work/$file" "$url/$file"
  (cd "$work" && grep "$file" SHA256SUMS | sha256sum -c --quiet -)
  mkdir "$root" && tar -xpf "$work/$file" -C "$root"
  # The neighbours: Ubuntu's Nginx and PostgreSQL 16, and a global Node.js 20.
  "$nspawn" -q -D "$root" --register=no --timezone=off --resolv-conf=replace-host --setenv=DEBIAN_FRONTEND=noninteractive bash -ec '
    printf "#!/bin/sh\nexit 101\n" >/usr/sbin/policy-rc.d; chmod +x /usr/sbin/policy-rc.d
    apt-get update -q; apt-get install -yq --no-install-recommends systemd systemd-sysv dbus nginx postgresql-16 git curl \
      ca-certificates xz-utils gpg gpgv openssl iproute2 procps tzdata shellcheck python3-minimal certbot libxml2 libicu74
    curl -fsS https://nodejs.org/dist/v20.20.1/node-v20.20.1-linux-x64.tar.xz | tar -xJ -C /usr --strip-components=1 --no-same-owner
    rm /usr/sbin/policy-rc.d; apt-get clean
    systemctl mask systemd-networkd systemd-resolved systemd-networkd-wait-online apt-daily.timer apt-daily-upgrade.timer e2scrub_all.timer' >"$work/provision.log" 2>&1 ||
    { tail -20 "$work/provision.log"; exit 1; }
  if [[ -n "$cache" ]]; then mkdir -p "$cache" && tar -cpf "$cache/base.tar" -C "$root" .; fi
fi

echo "$sha" >"$root/etc/atm-rehearsal"
cp "$bundle" "$root/root/atm.bundle"
install -m 0755 "$here/inside.sh" "$root/root/inside.sh"
cat >"$root/etc/systemd/system/rehearsal.service" <<'UNIT'
[Unit]
Description=ATM kit rehearsal
After=multi-user.target
[Service]
Type=oneshot
Environment=HOME=/root LANG=C.UTF-8
ExecStart=/bin/bash /root/inside.sh
StandardOutput=append:/root/rehearsal.log
StandardError=append:/root/rehearsal.log
ExecStopPost=/usr/bin/systemctl --no-block poweroff
UNIT
mkdir -p "$root/etc/systemd/system/default.target.wants"
ln -sf ../rehearsal.service "$root/etc/systemd/system/default.target.wants/rehearsal.service"
mkdir -p "$root/etc/systemd/system/multi-user.target.wants"
touch "$root/root/rehearsal.log"
ln -sfn /lib/systemd/system/multi-user.target "$root/etc/systemd/system/default.target"
mv "$root/etc/systemd/system/default.target.wants/rehearsal.service" "$root/etc/systemd/system/multi-user.target.wants/"
sed -i 's/^After=multi-user.target/After=nginx.service postgresql.service/' "$root/etc/systemd/system/rehearsal.service"

tail -n +1 -F "$root/root/rehearsal.log" 2>/dev/null &
tailer=$!
systemd-run --quiet --wait --collect --unit="$unit" -p Delegate=yes -p AllowedCPUs=0-1 -p MemoryMax=8G -p MemorySwapMax=0 \
  -p RuntimeMaxSec="${ATM_REHEARSAL_TIMEOUT:-2700}" \
  "$nspawn" -q -b -D "$root" --machine="$unit" --register=no --timezone=off --keep-unit --link-journal=no --resolv-conf=replace-host --console=pipe >"$work/console.log" 2>&1 || true
sleep 1
kill "$tailer" 2>/dev/null || true
grep -q '^REHEARSAL PASSED' "$root/root/rehearsal.log" || { tail -5 "$work/console.log"; exit 1; }
