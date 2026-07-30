#!/usr/bin/env python3
"""CLI entry point for the Python collectors.

Invoked by the Node ETL layer (see ``src/server/etl/connectors/python-bridge.ts``)
and usable directly for debugging::

    python python/run.py --list
    python python/run.py --collector rbi-wss
    python python/run.py --collector ogd --only IN.DIESEL.CONSUMPTION

Emits the ``SeriesUpdate`` JSON contract on stdout and nothing else, so the
caller can parse it without stripping log noise; diagnostics go to stderr.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys

from collectors import REGISTRY


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="India Macro Terminal — Python collectors")
    parser.add_argument("--collector", help="collector code to run")
    parser.add_argument("--only", help="comma-separated indicator codes to restrict to")
    parser.add_argument("--list", action="store_true", help="list collectors and exit")
    parser.add_argument("--verbose", action="store_true", help="debug logging on stderr")
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.WARNING,
        stream=sys.stderr,
        format="%(levelname)s %(name)s: %(message)s",
    )

    if args.list:
        for code, cls in REGISTRY.items():
            print(f"{code:12s} {cls.name}  →  {', '.join(cls.provides)}", file=sys.stderr)
        return 0

    if not args.collector:
        parser.error("--collector is required (or use --list)")

    collector_cls = REGISTRY.get(args.collector)
    if collector_cls is None:
        json.dump(
            {"series": [], "warnings": [f"unknown collector: {args.collector}"]},
            sys.stdout,
        )
        return 1

    only = [code.strip() for code in args.only.split(",")] if args.only else None
    result = collector_cls(only=only).run()

    json.dump(result.to_json(), sys.stdout)
    sys.stdout.write("\n")

    # A run that produced nothing at all is a failure the caller should notice.
    return 0 if result.series else 1


if __name__ == "__main__":
    raise SystemExit(main())
