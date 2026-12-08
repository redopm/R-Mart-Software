import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import sessionmaker, declarative_base

# Load backend/.env if present
_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(_BASE_DIR, ".env"))

DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
SQLITE_URL = os.getenv("SQLITE_URL", f"sqlite:///{os.path.join(_BASE_DIR, 'chhotashop_local.db')}").strip()


def _create_engine():
    """Use configured DATABASE_URL (e.g. PostgreSQL) first, fallback cleanly to SQLite."""
    if DATABASE_URL:
        try:
            connect_args = {"connect_timeout": 5} if DATABASE_URL.startswith("postgres") else {}
            eng = create_engine(
                DATABASE_URL,
                connect_args=connect_args,
                pool_pre_ping=True,
            )
            with eng.connect() as conn:
                conn.execute(text("SELECT 1"))
            print("Connected to primary database via DATABASE_URL")
            return eng
        except Exception as e:
            print(f"Primary DATABASE_URL unavailable ({e.__class__.__name__}), using SQLite fallback")

    connect_args = {"check_same_thread": False} if SQLITE_URL.startswith("sqlite") else {}
    eng = create_engine(SQLITE_URL, connect_args=connect_args)
    if SQLITE_URL.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_wal_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.execute("PRAGMA synchronous=NORMAL;")
            cursor.execute("PRAGMA busy_timeout=30000;")
            cursor.close()
    return eng


engine = _create_engine()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
