from pathlib import Path
import subprocess
import unittest


class TestCoach(unittest.TestCase):
    def test_coach(self):
        subprocess.run(["node", "--test", "test_8.cjs"], cwd=Path(__file__).parent, check=True, timeout=60)
