"""How sure a count can be. Small samples and small differences look like results."""

from __future__ import annotations

import math


def interval(passed: int, of: int, z: float = 1.96) -> tuple[float, float]:
    """Wilson's 95% interval of a share. It stays inside 0 and 1 and is honest at 0 of 20 and 20 of 20."""
    if of <= 0:
        return 0.0, 1.0
    p, z2 = passed / of, z * z
    middle, half = p + z2 / (2 * of), z * math.sqrt(p * (1 - p) / of + z2 / (4 * of * of))
    return max(0.0, (middle - half) / (1 + z2 / of)), min(1.0, (middle + half) / (1 + z2 / of))


def by_luck(only_first: int, only_second: int) -> float:
    """McNemar's exact test: two systems on the same questions, how often luck alone gives a difference this large. Only the
    questions on which they differ say anything."""
    n, k = only_first + only_second, min(only_first, only_second)
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2**n) if n else 1.0
