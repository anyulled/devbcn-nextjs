#!/bin/sh
set -eu

if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "Proceeding with production build"
  exit 1
fi

if [ -z "${VERCEL_GIT_PULL_REQUEST_ID:-}" ]; then
  echo "Skipping preview build: branch push is not associated with a pull request"
  exit 0
fi

branch="${VERCEL_GIT_COMMIT_REF:-}"
author="${VERCEL_GIT_COMMIT_AUTHOR_LOGIN:-}"

case "$branch" in
  dependabot/*|renovate/*|whitesource/*|scorecard)
    echo "Skipping preview build for automated branch: $branch"
    exit 0
    ;;
esac

case "$author" in
  "dependabot[bot]"|"renovate[bot]"|"github-actions[bot]")
    echo "Skipping preview build for automated author: $author"
    exit 0
    ;;
esac

echo "Proceeding with preview build for PR #${VERCEL_GIT_PULL_REQUEST_ID} on branch ${branch}"
exit 1
