#!/usr/bin/env bash
# Stands in for Airflow locally: calls POST /internal/jobs/<job> with the shared token (ADR-0004).
# Usage: scripts/run-job.sh <recompute-status|close-projects|milestone-alarm|health-check|purge-history|sync-retry>
set -euo pipefail
job="${1:?usage: run-job.sh <job-name>}"
base="${BACKEND_URL:-http://localhost:8000}"
token="${INTERNAL_API_TOKEN:-local-dev-token}"
curl -fsS -X POST -H "Authorization: Bearer ${token}" "${base}/internal/jobs/${job}"
echo
