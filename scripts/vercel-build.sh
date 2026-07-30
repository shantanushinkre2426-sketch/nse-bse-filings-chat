#!/usr/bin/env bash
#
# Vercel build.
#
# The terminal deploys in either of two shapes and this decides which:
#
#   No DATABASE_URL  → demo mode. Generate the Prisma client (the types are
#                      imported at compile time regardless) and build. Nothing
#                      touches a database.
#
#   DATABASE_URL set → apply migrations and seed the reference data, then build.
#                      Seeding is idempotent, so redeploys are safe.
#
set -euo pipefail

echo "▸ Generating Prisma client"
npx prisma generate

if [ -n "${DATABASE_URL:-}" ]; then
  echo "▸ DATABASE_URL present — applying migrations"
  npx prisma migrate deploy

  echo "▸ Seeding reference data (idempotent)"
  # A seed failure must not sink the deployment: the app still serves whatever
  # is already in the database, and the System page will show the gap.
  npm run db:seed || echo "  ! seed failed; continuing with the existing data"
else
  echo "▸ No DATABASE_URL — building in demo mode (bundled dataset, no database)"
fi

echo "▸ Building"
npx next build
