import unittest

from street_session import level_three


class DetailTiming(unittest.TestCase):
    def test_only_current_arrival_counts(self):
        trace = """
[WSU Trace] 1.pano-pano-displayed.51.2.1.1000
[WSU Trace] 2.pano-detail-started.51.3.1500
[WSU Trace] 3.pano-walk-start.52.-1.1600
[WSU Trace] 4.pano-detail-displayed.51.3.1700
[WSU Trace] 5.pano-pano-displayed.52.2.1.1800
[WSU Trace] 6.pano-detail-started.52.2.2000
[WSU Trace] 7.pano-detail-displayed.52.2.2200
[WSU Trace] 8.pano-detail-started.52.3.2500
[WSU Trace] 9.pano-detail-displayed.51.3.3000
[WSU Trace] 10.pano-detail-displayed.52.3.4600
[WSU Trace] 11.pano-detail-displayed.52.3.4700
"""
        self.assertEqual(list(level_three(trace)), [('52', 700, 2100, 2800)])


if __name__ == "__main__":
    unittest.main()
