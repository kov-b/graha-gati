"""The limits: what keeps a free site free, and one visitor from using it up for all.

- **Questions per visitor per day** (``DailyQuestions``): counted in memory against a keyed hash of the visitor's address
  and the day (UTC), never the address itself; yesterday's counts are dropped.
- **Requests per minute** (``MinuteCounts``), per address and for all together.
- **Model tokens per month and per day** for the whole site (``MonthlyTokens``).

All of it lives in the memory of one process, so a restart forgets it, the month's count too. The hard stop is the prepaid
credit of the account at Anthropic. Nothing here holds a question, an answer or a chart.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import secrets
import threading
import time
from collections.abc import Callable
from typing import Literal


class DailyQuestions:
    """A daily count per visitor, in memory. At most ``max_visitors`` are remembered in a day: past that a new visitor gets
    the chart's facts, so a flood of new addresses cannot grow the process's memory without end."""

    def __init__(self, limit: int, clock: Callable[[], dt.datetime] = lambda: dt.datetime.now(dt.UTC),
                 max_visitors: int = 100_000) -> None:  # fmt: skip
        self.limit, self._clock, self.max_visitors = limit, clock, max_visitors
        self._key = secrets.token_bytes(32)  # never written anywhere: a restart forgets every count
        self._day = ""
        self._counts: dict[bytes, int] = {}
        self._lock = threading.Lock()

    def _slot(self, visitor: str) -> bytes:
        day = self._clock().date().isoformat()
        if day != self._day:
            self._day, self._counts = day, {}
        return hmac.new(self._key, f"{day}|{visitor}".encode(), hashlib.sha256).digest()

    def take(self, visitor: str, n: int = 1) -> bool:
        """Count one question, or ``n`` for something that costs as much; False (and nothing counted) when that is more
        than the visitor has left today."""
        with self._lock:
            slot = self._slot(visitor)
            if self._counts.get(slot, 0) + n > self.limit:
                return False
            if slot not in self._counts and len(self._counts) >= self.max_visitors:
                return False
            self._counts[slot] = self._counts.get(slot, 0) + n
            return True

    def give_back(self, visitor: str, n: int = 1) -> None:
        """Return a question the model never answered (it failed, or the budget was used)."""
        with self._lock:
            slot = self._slot(visitor)
            if self._counts.get(slot):
                self._counts[slot] = max(0, self._counts[slot] - n)


class MinuteCounts:
    """Requests per address per minute, and for all together (Ask, and the MCP tools). Like
    ``DailyQuestions``: keyed hashes only, never the address, forgotten at the next minute, at most ``max_visitors``
    remembered. ``take`` answers the seconds to wait, or 0 when the request may go ahead."""

    def __init__(self, per_address: int, per_instance: int, max_visitors: int = 100_000,
                 clock: Callable[[], float] = time.time) -> None:  # fmt: skip
        self.per_address, self.per_instance, self.max_visitors, self._clock = (
            per_address,
            per_instance,
            max_visitors,
            clock,
        )
        self._key = secrets.token_bytes(32)
        self._minute = -1
        self._counts: dict[bytes, int] = {}
        self._total = 0
        self._lock = threading.Lock()

    def take(self, address: str, n: int = 1) -> int:
        with self._lock:
            now = self._clock()
            minute = int(now // 60)
            if minute != self._minute:
                self._minute, self._counts, self._total = minute, {}, 0
            wait = 60 - int(now % 60)
            slot = hmac.new(self._key, f"{minute}|{address}".encode(), hashlib.sha256).digest()
            used = self._counts.get(slot, 0)
            if used + n > self.per_address or self._total + n > self.per_instance:
                return wait
            if slot not in self._counts and len(self._counts) >= self.max_visitors:
                return wait
            self._counts[slot], self._total = used + n, self._total + n
            return 0


class MonthlyTokens:
    """The site's model tokens this month against ``budget``."""

    def __init__(self, budget: int, clock: Callable[[], dt.datetime] = lambda: dt.datetime.now(dt.UTC),
                 a_day: int | None = None) -> None:  # fmt: skip
        """``a_day``: what may be spent of it in one day (UTC), so that one evening can't use up a month (ADR 0148)."""
        self.budget, self.a_day, self._clock = budget, a_day, clock
        self._month, self._spent = "", 0
        self._day, self._today = "", 0
        self._lock = threading.Lock()

    def _roll(self) -> None:
        now = self._clock()
        if (month := now.strftime("%Y-%m")) != self._month:
            self._month, self._spent = month, 0
        if (day := now.date().isoformat()) != self._day:
            self._day, self._today = day, 0

    def spent(self) -> int:
        with self._lock:
            self._roll()
            return self._spent

    def available(self) -> bool:
        return self.used_up() is None

    def used_up(self) -> Literal["monthly-budget", "site-day"] | None:
        with self._lock:
            self._roll()
            if self._spent >= self.budget:
                return "monthly-budget"
            return "site-day" if self.a_day is not None and self._today >= self.a_day else None

    def add(self, tokens: int) -> None:
        with self._lock:
            self._roll()
            self._spent += tokens
            self._today += tokens
