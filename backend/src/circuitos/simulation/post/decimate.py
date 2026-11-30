"""Min/max decimation for display: keeps peaks and edges visible while bounding the point count."""

from __future__ import annotations

import itertools
from typing import Any

import numpy as np
from numpy.typing import NDArray


def minmax_decimate(
    x: NDArray[Any], ys: list[NDArray[Any]], max_points: int
) -> tuple[NDArray[Any], list[NDArray[Any]]]:
    """Reduce to at most about ``max_points`` samples, keeping in every bucket its first and last
    samples and the samples where **each** trace reaches its minimum and maximum (one shared set
    of indices, so traces stay aligned).

    Keeping the extremes of every trace, not only of the first one, matters for square waves
    (PWM, gate drive): picking the indices from another trace sampled them at arbitrary points
    of their periods and drew triangles instead of edges.
    """
    n = x.size
    if n <= max_points or max_points < 4:
        return x, ys
    per_bucket = 2 + 2 * max(1, len(ys))
    buckets = max(1, max_points // per_bucket)
    edges = np.linspace(0, n, buckets + 1, dtype=int)
    refs = [np.real(y) for y in ys] or [x]
    keep: list[int] = [0]
    for a, b in itertools.pairwise(edges):
        if b <= a:
            continue
        keep += [a, b - 1]
        for ref in refs:
            seg = ref[a:b]
            if not np.isfinite(seg).any():
                continue
            keep += [a + int(np.nanargmin(seg)), a + int(np.nanargmax(seg))]
    keep.append(n - 1)
    idx = np.unique(np.asarray(keep))
    return x[idx], [y[idx] for y in ys]


def window(x: NDArray[Any], start: float | None, stop: float | None) -> slice:
    """Indices of the samples inside ``[start, stop]`` plus one on each side (the line enters
    and leaves the window); ``x`` must be increasing."""
    lo = 0 if start is None else max(0, int(np.searchsorted(x, start, side="left")) - 1)
    hi = x.size if stop is None else min(x.size, int(np.searchsorted(x, stop, side="right")) + 1)
    return slice(lo, max(lo, hi))
