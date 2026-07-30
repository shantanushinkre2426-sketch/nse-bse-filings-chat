"""Tests for the Python collector layer.

Networking is never exercised: each test drives the parsing functions directly
or stubs the HTTP call, so the suite is deterministic and runs offline.
"""

from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from collectors import REGISTRY  # noqa: E402
from collectors.base import (  # noqa: E402
    CollectorResult,
    OfflineError,
    Point,
    SeriesUpdate,
    month_end,
    normalise,
    parse_month_label,
    to_float,
)
from collectors.ogd import parse_period  # noqa: E402
from collectors.rbi_wss import RbiWssCollector, matches, parse_reference_date  # noqa: E402


class TestNumberParsing:
    def test_parses_indian_grouped_numbers(self):
        assert to_float("1,23,456.7") == pytest.approx(123456.7)
        assert to_float("₹1,000") == pytest.approx(1000.0)
        assert to_float("6.5%") == pytest.approx(6.5)

    def test_treats_accounting_parentheses_as_negative(self):
        assert to_float("(12.3)") == pytest.approx(-12.3)

    def test_maps_agency_null_markers_to_nan(self):
        for marker in ("", "-", "--", "NA", "N.A.", "nil", None):
            assert math.isnan(to_float(marker))

    def test_passes_numerics_through(self):
        assert to_float(42) == 42.0
        assert to_float(4.2) == pytest.approx(4.2)


class TestDates:
    def test_month_end_handles_leap_years(self):
        assert month_end(2024, 2) == "2024-02-29"
        assert month_end(2026, 2) == "2026-02-28"
        assert month_end(2026, 12) == "2026-12-31"

    def test_parses_month_labels_in_several_shapes(self):
        assert parse_month_label("June 2026") == "2026-06-30"
        assert parse_month_label("Jun-2026") == "2026-06-30"
        assert parse_month_label("Feb, 2024") == "2024-02-29"

    def test_rejects_nonsense_labels(self):
        assert parse_month_label("Smarch 2026") is None
        assert parse_month_label("2026") is None
        assert parse_month_label("June 3026") is None

    def test_converts_fiscal_year_labels_to_period_end(self):
        assert parse_period("2025-26", "fiscal-year") == "2026-03-31"
        assert parse_period("2025/2026", "fiscal-year") == "2026-03-31"
        assert parse_period("2026", "year") == "2026-12-31"
        assert parse_period("2026-06-30T00:00:00", "iso") == "2026-06-30"
        assert parse_period("rubbish", "month-year") is None

    def test_extracts_the_wss_reference_date(self):
        assert parse_reference_date("As on 26 June 2026") == "2026-06-26"
        assert parse_reference_date("Week ended 3 Jan, 2025") == "2025-01-03"
        assert parse_reference_date("no date here") is None


class TestNormalise:
    def test_sorts_deduplicates_and_drops_bad_points(self):
        result = normalise(
            [
                Point("2026-02-28", 2.0),
                Point("2026-01-31", 1.0),
                Point("2026-02-28", 3.0),  # later wins
                Point("2026-03-31", float("nan")),
                Point("not-a-date", 9.0),
            ]
        )
        assert [p.date for p in result] == ["2026-01-31", "2026-02-28"]
        assert result[1].value == 3.0


class TestLabelMatching:
    def test_matches_case_and_whitespace_insensitively(self):
        assert matches("  Total   Reserves ", ("total reserves",))
        assert matches("Bank Credit of SCBs", ("bank credit",))
        assert not matches("Investments", ("bank credit",))


class TestSerialisation:
    def test_emits_the_node_contract(self):
        result = CollectorResult(
            series=[
                SeriesUpdate(
                    indicator_code="IN.FOREX.RESERVES",
                    points=[Point("2026-06-26", 712.4)],
                    resolved_via="rbi-wss",
                )
            ],
            warnings=["something minor"],
        )
        payload = result.to_json()

        assert payload["series"][0]["indicatorCode"] == "IN.FOREX.RESERVES"
        assert payload["series"][0]["resolvedVia"] == "rbi-wss"
        assert payload["series"][0]["points"] == [{"date": "2026-06-26", "value": 712.4}]
        assert payload["warnings"] == ["something minor"]
        # Must round-trip through JSON for the bridge to parse it.
        json.dumps(payload)

    def test_flags_provisional_points(self):
        assert Point("2026-06-26", 1.0, is_provisional=True).to_json()["isProvisional"] is True


class TestOfflineGuard:
    def test_refuses_network_access_when_offline(self, monkeypatch):
        monkeypatch.setenv("ETL_OFFLINE", "true")
        collector = RbiWssCollector()
        with pytest.raises(OfflineError):
            collector.get("https://example.com")

    def test_run_converts_the_refusal_into_a_warning(self, monkeypatch):
        monkeypatch.setenv("ETL_OFFLINE", "true")
        result = RbiWssCollector().run()
        assert result.series == []
        assert any("ETL_OFFLINE" in w for w in result.warnings)


class TestRegistry:
    def test_every_registered_collector_declares_its_identity(self):
        assert REGISTRY
        for code, cls in REGISTRY.items():
            assert cls.code == code
            assert cls.name
            assert cls.provides


class TestCli:
    def _run(self, *args: str) -> subprocess.CompletedProcess[str]:
        root = Path(__file__).resolve().parents[1]
        return subprocess.run(
            [sys.executable, str(root / "run.py"), *args],
            capture_output=True,
            text=True,
            cwd=root,
            env={"PATH": "/usr/bin:/bin", "ETL_OFFLINE": "true", "PYTHONPATH": str(root)},
            check=False,
        )

    def test_emits_pure_json_on_stdout(self):
        result = self._run("--collector", "rbi-wss")
        payload = json.loads(result.stdout)
        assert "series" in payload
        assert "warnings" in payload

    def test_reports_an_unknown_collector_without_crashing(self):
        result = self._run("--collector", "does-not-exist")
        payload = json.loads(result.stdout)
        assert payload["series"] == []
        assert "unknown collector" in payload["warnings"][0]
        assert result.returncode == 1
