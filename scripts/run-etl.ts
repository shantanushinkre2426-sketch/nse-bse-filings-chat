import 'dotenv/config';


import { log } from '@/lib/logger';
import { runAllConnectors, runConnector } from '@/server/etl/pipeline';
import { CONNECTORS } from '@/server/etl/registry';
import { evaluateAlerts } from '@/server/services/alerts';

import { shutdown } from './shutdown';

/**
 * One-shot ETL runner.
 *
 *   npm run etl:run                      every enabled connector
 *   npm run etl:run -- --connector=fred  a single connector
 *   npm run etl:run -- --full            full history rather than the tail
 *   npm run etl:run -- --only=IN.NIFTY50,IN.SENSEX
 *   npm run etl:run -- --list            show the registry and exit
 */

const logger = log('etl:cli');

function arg(name: string): string | undefined {
  const match = process.argv.find((a) => a.startsWith(`--${name}=`));
  return match?.split('=').slice(1).join('=');
}

function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

async function main(): Promise<void> {
  if (flag('list')) {
    console.log('\nRegistered connectors:\n');
    for (const connector of CONNECTORS) {
      const state = connector.isEnabled() ? 'enabled' : 'disabled (no credentials)';
      console.log(
        `  ${connector.code.padEnd(16)} ${state.padEnd(28)} every ${connector.intervalMinutes}m` +
          (connector.fallbacks?.length ? `  → ${connector.fallbacks.join(', ')}` : ''),
      );
    }
    console.log('');
    return;
  }

  const connector = arg('connector');
  const only = arg('only')?.split(',').map((s) => s.trim()).filter(Boolean);
  const full = flag('full');

  const startedAt = Date.now();
  logger.info({ connector: connector ?? 'all', full, only }, 'starting ETL run');

  const summaries = connector
    ? await runConnector(connector, { full, only })
    : await runAllConnectors({ full, only });

  console.log('\nRun summary\n');
  console.log(
    `  ${'connector'.padEnd(16)} ${'status'.padEnd(9)} ${'series'.padEnd(10)} ${'rows'.padEnd(8)} duration`,
  );
  for (const summary of summaries) {
    console.log(
      `  ${summary.connector.padEnd(16)} ${summary.status.padEnd(9)} ` +
        `${`${summary.seriesSucceeded}/${summary.seriesAttempted}`.padEnd(10)} ` +
        `${String(summary.rowsWritten).padEnd(8)} ${(summary.durationMs / 1000).toFixed(1)}s`,
    );
    if (summary.error) console.log(`    error: ${summary.error}`);
    for (const warning of summary.warnings.slice(0, 5)) {
      console.log(`    warn:  ${warning}`);
    }
    if (summary.warnings.length > 5) {
      console.log(`    …and ${summary.warnings.length - 5} more warnings`);
    }
  }

  const triggered = await evaluateAlerts();
  if (triggered.length) {
    console.log(`\nAlerts triggered: ${triggered.length}`);
    for (const event of triggered) console.log(`  ${event.alertName} — ${event.message}`);
  }

  const total = summaries.reduce((acc, s) => acc + s.rowsWritten, 0);
  console.log(`\nWrote ${total} observations in ${((Date.now() - startedAt) / 1000).toFixed(1)}s.\n`);

  // A run where nothing succeeded is a failure the CI job should see.
  const anySuccess = summaries.some((s) => s.status === 'SUCCESS' || s.status === 'PARTIAL');
  if (!anySuccess) process.exitCode = 1;
}

main()
  .catch((err) => {
    logger.error({ err: (err as Error).message }, 'ETL run failed');
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => shutdown(process.exitCode === 1 ? 1 : 0));
