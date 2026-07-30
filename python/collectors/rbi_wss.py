"""RBI Weekly Statistical Supplement.

The WSS is the highest-frequency official read on reserves, bank credit,
deposits and money supply. RBI publishes it as HTML tables every Friday
evening; the layout is stable enough to parse but changes wording occasionally,
so every field is looked up by a set of accepted labels rather than by position.
"""

from __future__ import annotations

import datetime as dt
import re
from collections.abc import Iterable

from lxml import html

from .base import Collector, CollectorResult, Point, SeriesUpdate, normalise, to_float

WSS_URL = "https://www.rbi.org.in/Scripts/WSSViewDetail.aspx"

#: Accepted row labels per indicator. Matching is case-insensitive substring.
ROW_LABELS: dict[str, tuple[str, ...]] = {
    "IN.FOREX.RESERVES": (
        "total reserves",
        "foreign exchange reserves",
    ),
    "IN.BANK.CREDIT.GROWTH": (
        "bank credit",
        "non-food credit",
    ),
    "IN.DEPOSIT.GROWTH": (
        "aggregate deposits",
        "total deposits",
    ),
    "IN.CURRENCY.CIRCULATION": (
        "currency in circulation",
        "notes in circulation",
    ),
}

#: US$ million → US$ billion for the reserves line.
SCALE: dict[str, float] = {"IN.FOREX.RESERVES": 1e-3}

DATE_PATTERN = re.compile(r"(\d{1,2})\s+([A-Za-z]{3,9})\.?\s*,?\s*(\d{4})")

MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


def parse_reference_date(text: str) -> str | None:
    """Extract the "as on 26 June 2026" date from a WSS header cell."""
    match = DATE_PATTERN.search(text)
    if not match:
        return None
    day, month_name, year = match.groups()
    month = MONTHS.get(month_name[:3].lower())
    if month is None:
        return None
    try:
        return dt.date(int(year), month, int(day)).isoformat()
    except ValueError:
        return None


def matches(label: str, candidates: Iterable[str]) -> bool:
    normalised = " ".join(label.lower().split())
    return any(candidate in normalised for candidate in candidates)


class RbiWssCollector(Collector):
    code = "rbi-wss"
    name = "RBI Weekly Statistical Supplement"
    provides = tuple(ROW_LABELS)

    def collect(self) -> CollectorResult:
        result = CollectorResult()
        response = self.get(WSS_URL)
        tree = html.fromstring(response.content)

        reference_date = self._reference_date(tree)
        if reference_date is None:
            result.warnings.append(
                f"{self.code}: could not determine the reference date from the WSS page"
            )
            return result

        found: dict[str, float] = {}
        for row in tree.xpath("//table//tr"):
            cells = [" ".join(cell.text_content().split()) for cell in row.xpath("./td|./th")]
            if len(cells) < 2:
                continue

            label = cells[0]
            for code, candidates in ROW_LABELS.items():
                if code in found or not self.wants(code):
                    continue
                if not matches(label, candidates):
                    continue

                # Take the first parseable numeric cell after the label.
                for cell in cells[1:]:
                    value = to_float(cell)
                    if value == value:  # not NaN
                        found[code] = value * SCALE.get(code, 1.0)
                        break

        for code, value in found.items():
            result.series.append(
                SeriesUpdate(
                    indicator_code=code,
                    points=normalise([Point(date=reference_date, value=value)]),
                    resolved_via=self.code,
                )
            )

        for code in ROW_LABELS:
            if self.wants(code) and code not in found:
                result.warnings.append(
                    f"{code}: no matching row in the WSS — the published layout may have changed"
                )

        return result

    def _reference_date(self, tree: html.HtmlElement) -> str | None:
        """The WSS states its reference week in the page heading."""
        for node in tree.xpath("//h1|//h2|//h3|//caption|//th|//p"):
            text = " ".join(node.text_content().split())
            if "as on" in text.lower() or "week ended" in text.lower():
                parsed = parse_reference_date(text)
                if parsed:
                    return parsed
        # Fall back to the most recent Friday, which is when the WSS is released.
        today = dt.date.today()
        return (today - dt.timedelta(days=(today.weekday() - 4) % 7)).isoformat()
