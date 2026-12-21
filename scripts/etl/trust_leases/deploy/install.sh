#!/usr/bin/env bash
# Install the weekly trust-lease refresh on the media box. Idempotent. Run from a checkout of origin/main:
#   cd ~/land-records-deploy/repo && git fetch -q origin main && git checkout -q -B media-refresh origin/main \
#     && bash scripts/etl/trust_leases/deploy/install.sh
# Does not deploy anything and does not run the job. It
#   1. copies lr-trust-leases.sh into ~/land-records-deploy/bin/
#   2. adds public/data/trust-leases to MANAGED in ~/land-records-deploy/bin/lr-data.py (backup kept)
#   3. installs the user systemd service and timer (Sunday 05:15 America/Boise) and enables the timer
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LR="$HOME/land-records-deploy"
UNITS="$HOME/.config/systemd/user"
[[ -f "$LR/bin/lr-lib.sh" && -f "$LR/bin/lr-data.py" ]] || { echo "land-records-deploy not found under $LR" >&2; exit 1; }

install -m755 "$HERE/lr-trust-leases.sh" "$LR/bin/lr-trust-leases.sh"

python3 - "$LR/bin/lr-data.py" <<'PY'
import py_compile, re, shutil, sys, time
path = sys.argv[1]
src = open(path).read()
ENTRY = '"public/data/trust-leases"'
if ENTRY in src:
    print("lr-data.py: trust-leases already managed")
    sys.exit(0)
m = re.search(r"^MANAGED = \[.*?\]", src, re.S | re.M)
if not m:
    sys.exit("lr-data.py: MANAGED list not found; edit by hand")
backup = f"{path}.bak-{time.strftime('%Y%m%d')}-trust"
shutil.copy2(path, backup)
block = m.group(0)
new = block[:-1].rstrip() + ", " + ENTRY + "]"
open(path, "w").write(src.replace(block, new, 1))
try:
    py_compile.compile(path, doraise=True, cfile="/tmp/lr-data-check.pyc")
except py_compile.PyCompileError as err:
    shutil.copy2(backup, path)
    sys.exit(f"lr-data.py no longer compiles, restored backup: {err}")
print("lr-data.py: added", ENTRY, "(backup", backup + ")")
PY

mkdir -p "$UNITS"
cp "$HERE/land-records-trust-leases.service" "$HERE/land-records-trust-leases.timer" "$UNITS/"
systemctl --user daemon-reload
systemctl --user enable --now land-records-trust-leases.timer
systemctl --user list-timers land-records-trust-leases.timer --no-pager
