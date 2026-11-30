import numpy as np

from circuitos.simulation.post.decimate import minmax_decimate, window


def test_decimation_keeps_peaks_and_ends():
    x = np.linspace(0, 1, 100_001)
    y = np.sin(2 * np.pi * 50 * x)
    y[12345] = 10.0  # isolated spike must survive
    xd, (yd,) = minmax_decimate(x, [y], 1000)
    assert xd.size <= 1002
    assert yd.max() == 10.0
    assert xd[0] == 0 and xd[-1] == 1


def test_no_decimation_when_small():
    x = np.arange(10.0)
    xd, _ys = minmax_decimate(x, [x], 100)
    assert xd is x


def test_every_trace_keeps_its_square_wave():
    # the first trace is slow; the second is a PWM with many periods per bucket boundary:
    # its edges must survive (both levels in every bucket), not only the first trace's extremes
    x = np.linspace(0, 1, 200_001)
    slow = x.copy()
    pwm = np.where((x * 1000) % 1 < 0.3, 5.0, 0.0)
    xd, (sd, pd) = minmax_decimate(x, [slow, pwm], 4000)
    assert xd.size <= 4002
    assert set(np.unique(pd)) == {0.0, 5.0}
    # at most one bucket per period: each bucket must show both levels of the PWM
    edges = np.linspace(0, x.size, 4000 // 6 + 1, dtype=int)
    hits = np.searchsorted(edges, np.searchsorted(x, xd), side="right") - 1
    for b in range(len(edges) - 1):
        vals = pd[hits == b]
        assert vals.min() == 0.0 and vals.max() == 5.0
    assert np.all(np.diff(sd) >= 0)


def test_window_includes_one_sample_each_side():
    x = np.arange(10.0)
    w = window(x, 2.5, 5.5)
    assert (x[w][0], x[w][-1]) == (2.0, 6.0)
    assert x[window(x, None, None)].size == 10
