import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { env } from '@/lib/env';

import { normalisePoints, type Connector, type ConnectorContext, type ConnectorResult, type SeriesUpdate } from '../types';

/**
 * Bridge to the Python collectors.
 *
 * Sources that publish HTML tables or spreadsheets are parsed in Python, where
 * lxml and pandas make it a few lines rather than a hand-rolled parser. The
 * child process speaks the same `SeriesUpdate` JSON contract the TypeScript
 * connectors return, so the pipeline treats both identically.
 *
 * The bridge disables itself when the Python tree or interpreter is absent —
 * a Vercel deployment has neither, and the terminal must still run there.
 */

const PYTHON_ROOT = path.join(process.cwd(), 'python');
const RUNNER = path.join(PYTHON_ROOT, 'run.py');

/** Wall-clock limit for a collector; a wedged scrape must not stall the cycle. */
const TIMEOUT_MS = 120_000;
/** Guard against a runaway collector flooding the pipe. */
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;

interface BridgeResponse {
  series?: {
    indicatorCode: string;
    resolvedVia?: string;
    points: { date: string; value: number; isProvisional?: boolean }[];
  }[];
  warnings?: string[];
}

function pythonExecutable(): string {
  return process.env.PYTHON_BIN ?? 'python3';
}

export function pythonAvailable(): boolean {
  return existsSync(RUNNER);
}

/**
 * Run one Python collector and parse its stdout.
 *
 * stderr is captured separately and surfaced as a warning: the runner logs
 * diagnostics there and keeps stdout pure JSON.
 */
export async function runPythonCollector(
  collector: string,
  options: { only?: string[]; timeoutMs?: number } = {},
): Promise<BridgeResponse> {
  const args = [RUNNER, '--collector', collector];
  if (options.only?.length) args.push('--only', options.only.join(','));

  return new Promise<BridgeResponse>((resolve, reject) => {
    const child = spawn(pythonExecutable(), args, {
      cwd: PYTHON_ROOT,
      env: {
        ...process.env,
        PYTHONPATH: PYTHON_ROOT,
        PYTHONUNBUFFERED: '1',
        // Propagate the offline switch so Python honours it too.
        ETL_OFFLINE: env().ETL_OFFLINE ? 'true' : '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let overflowed = false;

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`Python collector "${collector}" timed out after ${options.timeoutMs ?? TIMEOUT_MS}ms`));
    }, options.timeoutMs ?? TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length + chunk.length > MAX_OUTPUT_BYTES) {
        overflowed = true;
        child.kill('SIGKILL');
        return;
      }
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8').slice(0, 4_000);
    });

    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new Error(`Could not start ${pythonExecutable()}: ${error.message}`));
    });

    child.on('close', () => {
      clearTimeout(timer);

      if (overflowed) {
        reject(new Error(`Python collector "${collector}" produced more than ${MAX_OUTPUT_BYTES} bytes`));
        return;
      }

      // A non-zero exit means "nothing collected", which is still a valid,
      // parseable response carrying the warnings — so parse before judging.
      try {
        const parsed = JSON.parse(stdout.trim() || '{}') as BridgeResponse;
        if (stderr.trim()) {
          parsed.warnings = [...(parsed.warnings ?? []), `stderr: ${stderr.trim().split('\n').slice(-3).join(' | ')}`];
        }
        resolve(parsed);
      } catch {
        reject(
          new Error(
            `Python collector "${collector}" returned unparseable output. stderr: ${stderr.trim().slice(0, 300)}`,
          ),
        );
      }
    });
  });
}

/** Collector codes exposed by `python/run.py`, in the order they should run. */
const PYTHON_COLLECTORS = ['rbi-wss', 'ogd'] as const;

export const pythonConnector: Connector = {
  code: 'python',
  name: 'Python collectors (RBI WSS, OGD datasets)',
  sourceCode: 'RBI_DBIE',
  intervalMinutes: 60 * 4,
  fallbacks: ['baseline'],

  isEnabled: () => pythonAvailable(),

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    for (const collector of PYTHON_COLLECTORS) {
      try {
        const response = await runPythonCollector(collector, { only: ctx.only });
        warnings.push(...(response.warnings ?? []));

        for (const update of response.series ?? []) {
          const points = normalisePoints(update.points);
          if (points.length === 0) continue;
          series.push({
            indicatorCode: update.indicatorCode,
            points,
            resolvedVia: update.resolvedVia ?? `python:${collector}`,
          });
        }
      } catch (err) {
        warnings.push(`${collector}: ${(err as Error).message}`);
        ctx.logger.warn({ collector, err: (err as Error).message }, 'python collector failed');
      }
    }

    return { series, warnings };
  },
};
