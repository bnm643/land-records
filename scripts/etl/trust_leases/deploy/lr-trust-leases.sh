#!/usr/bin/env bash
# Weekly Western state-trust lease layer refresh (MT, NE, UT; AZ joins only when a full ASLD table is in
# scripts/etl/trust_leases/manual_inputs/az/). Deploys only if the published data changed and the build passes.
# Install path on the media box: ~/land-records-deploy/bin/lr-trust-leases.sh (see install.sh).
source "$(dirname "$0")/lr-lib.sh"
lr_begin trust-leases
lr_sync_repo
cd "$REPO"
lr_step trust-leases 1500 python3 scripts/etl/trust_leases/scripts/refresh_trust_leases.py --out public/data/trust-leases
lr_step trust-leases-tests 300 python3 -m unittest discover -s scripts/etl/trust_leases/tests
if (( FAILED_STEPS == 2 )); then die "trust-leases refresh and tests both failed"; fi
lr_finish_and_deploy
log "=== done trust-leases ==="
