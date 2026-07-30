"""Open Government Data (data.gov.in) collectors.

The OGD platform fronts MoSPI, the Ministry of Petroleum, CEA and others with a
uniform keyed REST API. The Node side already handles the simple cases; this
collector covers the datasets whose records need reshaping — long-format tables
with a category column that has to be pivoted, and fiscal-year labels that need
converting to period-end dates.
"""

from __future__ import annotations

import dataclasses
import os
from collections.abc import Sequence
from typing import Any

from .base import (
    Collector,
    CollectorResult,
    Point,
    SeriesUpdate,
    normalise,
    parse_month_label,
    to_float,
)

OGD_BASE = "https://api.data.gov.in/resource"


@dataclasses.dataclass(frozen=True)
class OgdSeries:
    """Mapping from an OGD resource to one indicator series."""

    indicator_code: str
    resource: str
    date_field: str
    value_field: str
    #: Row filters applied server-side, e.g. ``{"group": "General"}``.
    filters: dict[str, str] = dataclasses.field(default_factory=dict)
    #: ``month-year``, ``fiscal-year``, ``iso`` or ``year``.
    date_format: str = "month-year"
    scale: float = 1.0


SERIES: tuple[OgdSeries, ...] = (
    OgdSeries(
        indicator_code="IN.PETROL.CONSUMPTION",
        resource="d0f4e4d0-1b03-4c0f-9b2f-3f37e2d2f4a1",
        date_field="month",
        value_field="quantity",
        filters={"product": "MS (Petrol)"},
        scale=1e-3,  # thousand tonnes → million tonnes
    ),
    OgdSeries(
        indicator_code="IN.DIESEL.CONSUMPTION",
        resource="d0f4e4d0-1b03-4c0f-9b2f-3f37e2d2f4a1",
        date_field="month",
        value_field="quantity",
        filters={"product": "HSD (Diesel)"},
        scale=1e-3,
    ),
    OgdSeries(
        indicator_code="IN.POWER.GENERATION",
        resource="4c6a0b47-2e6c-4f4b-9f0e-6a1c2b3d4e5f",
        date_field="month",
        value_field="generation",
        scale=1e-3,  # GWh → TWh
    ),
)


def parse_period(label: str, date_format: str) -> str | None:
    """Convert an OGD period label to a period-end ISO date."""
    text = str(label).strip()

    if date_format == "iso":
        return text[:10] if len(text) >= 10 else None

    if date_format == "month-year":
        return parse_month_label(text)

    if date_format == "year":
        return f"{int(text)}-12-31" if text.isdigit() else None

    if date_format == "fiscal-year":
        # "2025-26" or "2025-2026" → the fiscal year ending 31 March 2026.
        parts = text.replace("/", "-").split("-")
        if len(parts) != 2 or not parts[0].isdigit():
            return None
        return f"{int(parts[0]) + 1}-03-31"

    return None


class OgdCollector(Collector):
    code = "ogd"
    name = "Open Government Data Platform India"
    provides = tuple(s.indicator_code for s in SERIES)

    def collect(self) -> CollectorResult:
        result = CollectorResult()

        api_key = os.environ.get("DATA_GOV_IN_KEY")
        if not api_key:
            result.warnings.append(f"{self.code}: DATA_GOV_IN_KEY is not configured")
            return result

        for spec in SERIES:
            if not self.wants(spec.indicator_code):
                continue
            try:
                points = self._fetch(spec, api_key)
            except Exception as error:  # noqa: BLE001 — isolate per series
                result.warnings.append(f"{spec.indicator_code}: {error}")
                continue

            if not points:
                result.warnings.append(
                    f"{spec.indicator_code}: resource returned no usable rows"
                )
                continue

            result.series.append(
                SeriesUpdate(
                    indicator_code=spec.indicator_code,
                    points=points,
                    resolved_via=self.code,
                )
            )

        return result

    def _fetch(self, spec: OgdSeries, api_key: str) -> list[Point]:
        params: dict[str, Any] = {
            "api-key": api_key,
            "format": "json",
            "limit": 2000,
        }
        for field, value in spec.filters.items():
            params[f"filters[{field}]"] = value

        response = self.get(f"{OGD_BASE}/{spec.resource}", params=params)
        payload = response.json()

        records: Sequence[dict[str, Any]] = payload.get("records", []) or []
        points: list[Point] = []

        for record in records:
            date = parse_period(record.get(spec.date_field, ""), spec.date_format)
            value = to_float(record.get(spec.value_field))
            if date and value == value:  # not NaN
                points.append(Point(date=date, value=value * spec.scale))

        return normalise(points)


__all__ = ["OgdCollector", "OgdSeries", "parse_period"]
