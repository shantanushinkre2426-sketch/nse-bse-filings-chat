"""Python data collectors for sources that are impractical to parse in Node.

Register new collectors in :data:`REGISTRY`; ``python/run.py`` dispatches on it.
"""

from __future__ import annotations

from .base import Collector, CollectorResult, Point, SeriesUpdate
from .ogd import OgdCollector
from .rbi_wss import RbiWssCollector

REGISTRY: dict[str, type[Collector]] = {
    RbiWssCollector.code: RbiWssCollector,
    OgdCollector.code: OgdCollector,
}

__all__ = [
    "Collector",
    "CollectorResult",
    "OgdCollector",
    "Point",
    "RbiWssCollector",
    "REGISTRY",
    "SeriesUpdate",
]
