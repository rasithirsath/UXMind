
import sqlite3
import shutil
from pathlib import Path
from datetime import datetime

BASE_DIR = Path(__file__).resolve().parent

DATABASES = {
    "main": {
        "path": BASE_DIR / "uxmind.db",
        "tables": ["events"],
    },
    "heatmaps": {
        "path": BASE_DIR / "heatmaps.db",
        "tables": ["heatmap_clicks"],
    },
}

backup_dir = BASE_DIR / "database_backups" / datetime.now().strftime("%Y%m%d_%H%M%S")
backup_dir.mkdir(parents=True, exist_ok=True)

for name, config in DATABASES.items():
    db_path = config["path"]

    if not db_path.exists():
        print(f"[SKIP] {db_path.name} does not exist.")
        continue

    backup_path = backup_dir / db_path.name
    shutil.copy2(db_path, backup_path)

    connection = sqlite3.connect(db_path)

    try:
        existing_tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }

        for table in config["tables"]:
            if table not in existing_tables:
                print(f"[SKIP] Table {table} not found in {db_path.name}.")
                continue

            count = connection.execute(
                f'SELECT COUNT(*) FROM "{table}"'
            ).fetchone()[0]

            connection.execute(f'DELETE FROM "{table}"')
            print(f"[CLEARED] {table}: {count} records")

        connection.commit()

    finally:
        connection.close()

print("\nAnalytics reset completed.")
print(f"Database backups saved at: {backup_dir}")
