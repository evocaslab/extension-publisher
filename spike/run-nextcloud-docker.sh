#!/usr/bin/env bash
# Run the throwaway Docker Nextcloud spike end to end and always tear down the container on exit.
# Usage: spike/run-nextcloud-docker.sh [--dry-run] [-h|--help]
# Environment variables:
#   NEXTCLOUD_SPIKE_PORT       Host port bound on 127.0.0.1 (default: 18080)
#   NEXTCLOUD_SPIKE_USER       Nextcloud admin username (default: admin)
#   NEXTCLOUD_SPIKE_CONTAINER  Docker container name (default: publisher-spike-nc-<pid>)
#   NEXTCLOUD_SPIKE_TIMEOUT    Readiness timeout in seconds (default: 120)
#   NEXTCLOUD_SPIKE_SHOT       Screenshot output path (default: tmp/nextcloud-spike.png)
#   PLAYWRIGHT_DIR             Directory from which Node can resolve playwright-core
#   CHROMIUM_BIN               Path to Chromium/Chrome executable
set -euo pipefail

usage() {
    sed -n '2,11s/^# \{0,1\}//p' "${0}" >&2
}

fail() {
    echo "run-nextcloud-docker: ${1}" >&2
    exit 1
}

dry_run=false
while [[ $# -gt 0 ]]; do
    case "${1}" in
        -n|--dry-run)
            dry_run=true
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "run-nextcloud-docker: unknown option: ${1}" >&2
            usage
            exit 2
            ;;
    esac
done

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "${script_dir}/.." && pwd)"

port="${NEXTCLOUD_SPIKE_PORT:-18080}"
admin_user="${NEXTCLOUD_SPIKE_USER:-admin}"
container_name="${NEXTCLOUD_SPIKE_CONTAINER:-publisher-spike-nc-$$}"
timeout_secs="${NEXTCLOUD_SPIKE_TIMEOUT:-120}"
shot_path="${NEXTCLOUD_SPIKE_SHOT:-tmp/nextcloud-spike.png}"
base_url="http://127.0.0.1:${port}"

container_started=false
cleanup() {
    if [[ "${dry_run}" == true ]]; then
        return 0
    fi
    if [[ "${container_started}" == true ]]; then
        docker rm -f "${container_name}" >/dev/null 2>&1 || true
    fi
}
trap cleanup EXIT

generate_password() {
    if [[ -r /proc/sys/kernel/random/uuid ]]; then
        tr -d '-' </proc/sys/kernel/random/uuid
    else
        od -An -tx1 -N16 /dev/urandom | tr -d ' \n'
    fi
}

detect_playwright_dir() {
    if [[ -n "${PLAYWRIGHT_DIR:-}" ]]; then
        printf '%s\n' "${PLAYWRIGHT_DIR}"
        return 0
    fi
    local candidate
    for candidate in \
        "${repo_root}" \
        "${repo_root}/node_modules" \
        "${HOME}/.npm-global/lib/node_modules" \
        "/usr/local/lib/node_modules" \
        "/usr/lib/node_modules"; do
        if [[ -d "${candidate}/playwright-core" || -d "${candidate}/node_modules/playwright-core" ]]; then
            printf '%s\n' "${candidate}"
            return 0
        fi
    done
    return 1
}

detect_chromium_bin() {
    if [[ -n "${CHROMIUM_BIN:-}" ]]; then
        printf '%s\n' "${CHROMIUM_BIN}"
        return 0
    fi
    local cmd found
    for cmd in chromium chromium-browser google-chrome google-chrome-stable; do
        if found="$(command -v "${cmd}" 2>/dev/null)"; then
            printf '%s\n' "${found}"
            return 0
        fi
    done
    local candidate
    for candidate in \
        "${HOME}"/.cache/ms-playwright/chromium-*/chrome-linux/chrome \
        "${HOME}"/.cache/ms-playwright/chromium-*/chrome-linux64/chrome; do
        if [[ -x "${candidate}" ]]; then
            printf '%s\n' "${candidate}"
            return 0
        fi
    done
    return 1
}

fetch_status() {
    if command -v curl >/dev/null 2>&1; then
        curl -fsS "${base_url}/status.php" 2>/dev/null || true
    else
        node -e 'fetch(process.argv[1]).then(r => r.ok ? r.text() : "").then(t => process.stdout.write(t)).catch(() => {})' "${base_url}/status.php"
    fi
}

playwright_dir="$(detect_playwright_dir || true)"
chromium_bin="$(detect_chromium_bin || true)"

if [[ "${dry_run}" == true ]]; then
    pw_display="${playwright_dir:-<PLAYWRIGHT_DIR>}"
    chrome_display="${chromium_bin:-<CHROMIUM_BIN>}"
    cat <<EOF
[dry-run] docker run -d --name ${container_name} -p 127.0.0.1:${port}:80 -e SQLITE_DATABASE=nc -e NEXTCLOUD_ADMIN_USER=${admin_user} -e NEXTCLOUD_ADMIN_PASSWORD=<ephemeral> nextcloud:latest
[dry-run] wait up to ${timeout_secs}s for ${base_url}/status.php ("installed":true)
[dry-run] docker exec -u www-data ${container_name} php occ app:disable firstrunwizard
[dry-run] mkdir -p $(dirname "${shot_path}")
[dry-run] node ${repo_root}/spike/nextcloud-session.mjs ${pw_display} ${chrome_display} ${base_url} ${admin_user} <ephemeral> ${shot_path}
[dry-run] trap EXIT: docker rm -f ${container_name}
EOF
    exit 0
fi

command -v docker >/dev/null 2>&1 || fail "docker not found in PATH"
command -v node >/dev/null 2>&1 || fail "node not found in PATH"
[[ -n "${playwright_dir}" ]] || fail "playwright-core not found; set PLAYWRIGHT_DIR"
[[ -n "${chromium_bin}" ]] || fail "Chromium not found; set CHROMIUM_BIN"

admin_password="$(generate_password)"

container_started=true
docker run -d \
    --name "${container_name}" \
    -p "127.0.0.1:${port}:80" \
    -e SQLITE_DATABASE=nc \
    -e "NEXTCLOUD_ADMIN_USER=${admin_user}" \
    -e "NEXTCLOUD_ADMIN_PASSWORD=${admin_password}" \
    nextcloud:latest >/dev/null

deadline=$((SECONDS + timeout_secs))
ready=false
while (( SECONDS < deadline )); do
    if fetch_status | grep -qE '"installed"[[:space:]]*:[[:space:]]*true'; then
        ready=true
        break
    fi
    sleep 2
done
[[ "${ready}" == true ]] || fail "Nextcloud did not become ready within ${timeout_secs}s at ${base_url}/status.php"

docker exec -u www-data "${container_name}" php occ app:disable firstrunwizard

mkdir -p "$(dirname "${shot_path}")"
node "${repo_root}/spike/nextcloud-session.mjs" \
    "${playwright_dir}" \
    "${chromium_bin}" \
    "${base_url}" \
    "${admin_user}" \
    "${admin_password}" \
    "${shot_path}"

echo "run-nextcloud-docker: screenshot saved to ${shot_path}"
