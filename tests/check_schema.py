import sqlite3
from pathlib import Path

migration = Path("migrations/0001_create_episodes.sql").read_text(encoding="utf-8")
connection = sqlite3.connect(":memory:")
connection.executescript(migration)

tables = {
    row[0]
    for row in connection.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    )
}
assert {"anime", "episodes"}.issubset(tables), tables

connection.execute(
    "INSERT INTO anime (slug, title) VALUES (?, ?)",
    ("sample-anime", "عنوان اختبار")
)
anime_id = connection.execute(
    "SELECT id FROM anime WHERE slug = ?", ("sample-anime",)
).fetchone()[0]

connection.execute(
    """INSERT INTO episodes
       (anime_id, season_number, episode_number, title, original_filename,
        stream_uid, upload_status, stream_state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
    (anime_id, 1, 1, "حلقة اختبار", "sample.mp4", "test-stream-uid",
     "pending_upload", "pendingupload")
)

row = connection.execute(
    "SELECT upload_status, stream_state FROM episodes WHERE stream_uid = ?",
    ("test-stream-uid",)
).fetchone()
assert row == ("pending_upload", "pendingupload"), row

try:
    connection.execute(
        """INSERT INTO episodes
           (anime_id, season_number, episode_number, title, original_filename,
            stream_uid, upload_status)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (anime_id, 1, 1, "تكرار", "duplicate.mp4", "duplicate-stream-uid", "processing")
    )
except sqlite3.IntegrityError:
    pass
else:
    raise AssertionError("Duplicate season/episode pair was accepted")

print("D1 schema smoke test passed.")
