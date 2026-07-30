"""Base machinery for Python data collectors.

Some Indian statistical sources publish only spreadsheets, PDFs or HTML tables.
Parsing those in Node is possible but unpleasant; pandas and lxml do it in a few
lines. Those sources therefore live here, and the Node ETL invokes them through
``python/run.py``, which emits the same ``SeriesUpdate`` JSON contract the
TypeScript connectors return.

The contract, mirrored from ``src/server/etl/types.ts``::

    {
      "series": [
        {
          "indicatorCode": "IN.FOREX.RESERVES",
          "resolvedVia": "rbi-wss",
          "points": [{"date": "2026-06-26", "value": 712.4}]
        }
      ],
      "warnings": ["IN.M3.GROWTH: column not found"]
    }
"""

from __future__ import annotations

import abc
import dataclasses
import datetime as dt
import logging
import math
import os
import random
import time
from typing import Any, Iterable, Sequence

import requests

logger = logging.getLogger(__name__)

USER_AGENT = (
    "IndiaMacroTerminal/1.0 (+https://github.com/india-macro-terminal) "
    "Mozilla/5.0 (compatible)"
)

DEFAULT_TIMEOUT = 30.0
DEFAULT_ATTEMPTS = 3


class OfflineError(RuntimeError):
    """Raised when ``ETL_OFFLINE`` forbids an outbound request."""


def offline() -> bool:
    return os.environ.get("ETL_OFFLINE", "").lower() in {"1", "true", "yes"}


@dataclasses.dataclass(frozen=True)
class Point:
    """One observation. ``date`` is ISO ``YYYY-MM-DD``, period-end."""

    date: str
    value: float
    is_provisional: bool = False

    def to_json(self) -> dict[str, Any]:
        payload: dict[str, Any] = {"date": self.date, "value": self.value}
        if self.is_provisional:
            payload["isProvisional"] = True
        return payload


@dataclasses.dataclass
class SeriesUpdate:
    indicator_code: str
    points: list[Point]
    resolved_via: str

    def to_json(self) -> dict[str, Any]:
        return {
            "indicatorCode": self.indicator_code,
            "resolvedVia": self.resolved_via,
            "points": [p.to_json() for p in self.points],
        }


@dataclasses.dataclass
class CollectorResult:
    series: list[SeriesUpdate] = dataclasses.field(default_factory=list)
    warnings: list[str] = dataclasses.field(default_factory=list)

    def to_json(self) -> dict[str, Any]:
        return {
            "series": [s.to_json() for s in self.series],
            "warnings": self.warnings,
        }


def normalise(points: Iterable[Point]) -> list[Point]:
    """Drop non-finite values, de-duplicate on date (last wins), sort ascending."""
    by_date: dict[str, Point] = {}
    for point in points:
        if point.value is None or not math.isfinite(point.value):
            continue
        try:
            dt.date.fromisoformat(point.date)
        except ValueError:
            continue
        by_date[point.date] = point
    return [by_date[key] for key in sorted(by_date)]


def month_end(year: int, month: int) -> str:
    """Last calendar day of a month, as an ISO date."""
    if month == 12:
        following = dt.date(year + 1, 1, 1)
    else:
        following = dt.date(year, month + 1, 1)
    return (following - dt.timedelta(days=1)).isoformat()


MONTHS = {
    name.lower(): index
    for index, name in enumerate(
        [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December",
        ],
        start=1,
    )
}
MONTHS.update({name[:3]: index for name, index in list(MONTHS.items())})


def parse_month_label(label: str) -> str | None:
    """``"June 2026"`` or ``"Jun-2026"`` → ``"2026-06-30"``."""
    cleaned = label.strip().replace("-", " ").replace(",", " ")
    parts = [p for p in cleaned.split() if p]
    if len(parts) != 2:
        return None
    month = MONTHS.get(parts[0].lower())
    if month is None:
        return None
    try:
        year = int(parts[1])
    except ValueError:
        return None
    if year < 1900 or year > 2200:
        return None
    return month_end(year, month)


def to_float(value: Any) -> float:
    """Parse the numeric formats Indian agencies publish: ``1,23,456.7``, ``-``, ``(12.3)``."""
    if value is None:
        return float("nan")
    if isinstance(value, (int, float)):
        return float(value)

    text = str(value).strip()
    if text in {"", "-", "--", "NA", "N.A.", "n.a.", "nil", "Nil"}:
        return float("nan")

    negative = text.startswith("(") and text.endswith(")")
    if negative:
        text = text[1:-1]

    text = text.replace(",", "").replace("₹", "").replace("%", "").strip()
    try:
        parsed = float(text)
    except ValueError:
        return float("nan")
    return -parsed if negative else parsed


class Collector(abc.ABC):
    """A source-specific collector.

    Subclasses implement :meth:`collect` and declare which indicator codes they
    can produce. Networking, retry and offline enforcement live here.
    """

    #: Stable machine name, matching the connector code on the Node side.
    code: str = ""
    #: Human-readable source name, used in log lines and warnings.
    name: str = ""
    #: Indicator codes this collector can produce.
    provides: Sequence[str] = ()

    def __init__(self, only: Sequence[str] | None = None) -> None:
        self.only = set(only) if only else None
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/json,*/*",
                "Accept-Language": "en-IN,en;q=0.9",
            }
        )

    def wants(self, indicator_code: str) -> bool:
        return self.only is None or indicator_code in self.only

    def get(
        self,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        timeout: float = DEFAULT_TIMEOUT,
        attempts: int = DEFAULT_ATTEMPTS,
    ) -> requests.Response:
        """GET with exponential backoff and full jitter."""
        if offline():
            raise OfflineError(f"ETL_OFFLINE is set — refusing request to {url}")

        last_error: Exception | None = None
        for attempt in range(1, attempts + 1):
            try:
                response = self.session.get(url, params=params, timeout=timeout)
                if response.status_code == 429 or response.status_code >= 500:
                    raise requests.HTTPError(
                        f"{response.status_code} from {url}", response=response
                    )
                response.raise_for_status()
                return response
            except Exception as error:  # noqa: BLE001 — retry on anything transient
                last_error = error
                if attempt == attempts:
                    break
                delay = random.uniform(0, min(0.7 * 2 ** (attempt - 1), 12.0))
                logger.warning(
                    "retrying %s (attempt %d/%d) after %.1fs: %s",
                    url, attempt, attempts, delay, error,
                )
                time.sleep(delay)

        assert last_error is not None
        raise last_error

    @abc.abstractmethod
    def collect(self) -> CollectorResult:
        """Fetch and parse, returning canonical series."""

    def run(self) -> CollectorResult:
        """Execute, converting an unexpected failure into a warning."""
        try:
            return self.collect()
        except OfflineError as error:
            return CollectorResult(warnings=[f"{self.code}: {error}"])
        except Exception as error:  # noqa: BLE001 — one bad source must not stop the run
            logger.exception("collector %s failed", self.code)
            return CollectorResult(warnings=[f"{self.code}: {type(error).__name__}: {error}"])
