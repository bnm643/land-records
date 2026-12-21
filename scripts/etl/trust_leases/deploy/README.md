# Media-box install (weekly trust-lease refresh)

Sunday 05:15 America/Boise, after the 04:00 weekly refresh and the 04:45 disputes job (the shared flock queues them anyway).
The job refreshes MT, NE and UT into `public/data/trust-leases/`, runs the pipeline tests, and deploys only if the published
data changed and the build passes. Arizona joins only when a full ASLD table is present in
`scripts/etl/trust_leases/manual_inputs/az/` (a browser-downloaded PDF); the partial seed is never published.

After this folder is on `origin/main`:

```bash
cd ~/land-records-deploy/repo && git fetch -q origin main && git checkout -q -B media-refresh origin/main \
  && bash scripts/etl/trust_leases/deploy/install.sh
```

Check without deploying (clean clone, real fetch, stops before build/deploy):

```bash
LR_NO_DEPLOY=1 ~/land-records-deploy/bin/lr-trust-leases.sh; tail -20 ~/var/land-records/logs/trust-leases.log
```

Needs `python3` and poppler `pdftotext` on the box. Health: `python3 scripts/etl/trust_leases/scripts/check_freshness.py --data public/data/trust-leases`.
