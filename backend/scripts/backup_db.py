import datetime
import gzip
import os
import shutil
import sqlite3
import subprocess
import sys
import time
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BASE_DIR, ".env"))

BACKUP_DIR = os.path.join(BASE_DIR, "backups")
RETENTION_DAYS = int(os.getenv("BACKUP_RETENTION_DAYS", "30"))


def _rotate_old_backups():
    cutoff = time.time() - (RETENTION_DAYS * 86400)
    for fname in os.listdir(BACKUP_DIR):
        fpath = os.path.join(BACKUP_DIR, fname)
        if os.path.isfile(fpath) and os.path.getmtime(fpath) < cutoff:
            os.remove(fpath)
            print(f"Deleted expired backup: {fname}")


def backup_postgres(db_url: str, stamp: str):
    out_path = os.path.join(BACKUP_DIR, f"chhotashop_pg_{stamp}.sql.gz")
    proc = subprocess.Popen(["pg_dump", db_url], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    with gzip.open(out_path, "wb") as gz:
        assert proc.stdout is not None
        shutil.copyfileobj(proc.stdout, gz)
    _, err = proc.communicate()
    if proc.returncode != 0:
        if os.path.exists(out_path):
            os.remove(out_path)
        raise RuntimeError(f"pg_dump failed: {err.decode('utf-8', errors='replace')}")
    print(f"PostgreSQL backup created: {out_path}")
    return out_path


def backup_sqlite(sqlite_url: str, stamp: str):
    raw_path = sqlite_url.replace("sqlite:///", "", 1)
    if not os.path.isabs(raw_path):
        raw_path = os.path.normpath(os.path.join(BASE_DIR, raw_path))
    if not os.path.exists(raw_path):
        raise FileNotFoundError(f"SQLite file not found: {raw_path}")

    tmp_path = os.path.join(BACKUP_DIR, f"tmp_{stamp}.db")
    out_path = os.path.join(BACKUP_DIR, f"chhotashop_sqlite_{stamp}.db.gz")

    src = sqlite3.connect(raw_path)
    dst = sqlite3.connect(tmp_path)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()

    with open(tmp_path, "rb") as f_in, gzip.open(out_path, "wb") as f_out:
        shutil.copyfileobj(f_in, f_out)
    os.remove(tmp_path)
    print(f"SQLite backup created: {out_path}")
    return out_path


def main():
    os.makedirs(BACKUP_DIR, exist_ok=True)
    stamp = datetime.datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    db_url = os.getenv("DATABASE_URL", "").strip()
    sqlite_url = os.getenv("SQLITE_URL", "sqlite:///./chhotashop_local.db").strip()

    if db_url.startswith("postgres"):
        backup_postgres(db_url, stamp)
    else:
        backup_sqlite(sqlite_url, stamp)

    _rotate_old_backups()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"BACKUP ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
