from datetime import datetime, timedelta, timezone
import gzip
import importlib.util
import io
from pathlib import Path
import sqlite3
import tarfile
from tempfile import TemporaryDirectory
import unittest


spec = importlib.util.spec_from_file_location(
    "retention", Path(__file__).with_name("retain-production-backups.py")
)
retention = importlib.util.module_from_spec(spec)
spec.loader.exec_module(retention)


class BackupRetentionTest(unittest.TestCase):
    def test_retains_recent_rollbacks_and_latest_points_for_calendar_periods(self):
        now = datetime(2026, 12, 15, 20, tzinfo=timezone(timedelta(hours=-3)))
        groups = {str(days): now - timedelta(days=days) for days in range(95)}
        groups["previous_today"] = now - timedelta(hours=13)
        groups["old_same_day"] = groups["2"] - timedelta(hours=1)
        selected = retention.retention(groups, now)
        self.assertTrue({str(i) for i in range(7)} <= selected)
        self.assertIn("previous_today", selected)
        self.assertNotIn("old_same_day", selected)
        self.assertTrue({"9", "15", "16", "45"} <= selected)
        self.assertNotIn("94", selected)
        self.assertNotIn("10", selected)

    def test_restores_database_from_archive_and_rejects_corrupt_gzip(self):
        with TemporaryDirectory() as directory:
            base = Path(directory)
            source = base / "source.db"
            with sqlite3.connect(source) as db:
                db.execute("CREATE TABLE example (id INTEGER PRIMARY KEY)")
            db.close()
            archive = base / "backup.tar.gz"
            with tarfile.open(archive, "w:gz") as tar:
                for folder in ("release/config", "release/runtime"):
                    info = tarfile.TarInfo(folder)
                    info.type = tarfile.DIRTYPE
                    tar.addfile(info)
                manifest = tarfile.TarInfo("release/manifest.txt")
                manifest.size = 1
                tar.addfile(manifest, io.BytesIO(b"x"))
                tar.add(source, arcname="release/database/source.db")
            restored = base / "restore.db"
            self.assertEqual(retention.verify_archive(archive, restored), 1)
            self.assertFalse(restored.exists())
            archive.write_bytes(archive.read_bytes()[:-5])
            with self.assertRaises((EOFError, gzip.BadGzipFile)):
                retention.verify_archive(archive, restored)


if __name__ == "__main__":
    unittest.main()
