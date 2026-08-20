import aiosqlite
import os
from loguru import logger
from app.core.config import settings


async def get_db_path() -> str:
    return settings.DATABASE_PATH


async def init_db():
    db_file = await get_db_path()
    logger.info(f"Initializing SQLite database at: {db_file}")
    
    async with aiosqlite.connect(db_file) as db:
        await db.execute("PRAGMA foreign_keys = ON;")
        await db.execute("PRAGMA journal_mode = WAL;")

        # Items Table
        await db.execute("""
            CREATE TABLE IF NOT EXISTS items (
                id TEXT PRIMARY KEY,
                source_type TEXT NOT NULL,
                title TEXT NOT NULL,
                url TEXT,
                raw_content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                chunk_count INTEGER DEFAULT 0
            );
        """)

        # Chunks Table
        await db.execute("""
            CREATE TABLE IF NOT EXISTS chunks (
                id TEXT PRIMARY KEY,
                item_id TEXT NOT NULL,
                chunk_index INTEGER NOT NULL,
                content TEXT NOT NULL,
                token_count INTEGER NOT NULL,
                embedding BLOB NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
            );
        """)

        # Indexes
        await db.execute("CREATE INDEX IF NOT EXISTS idx_chunks_item_id ON chunks(item_id);")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_items_created_at ON items(created_at DESC);")
        
        await db.commit()
    logger.info("SQLite database schema initialized successfully")


async def get_db():
    db_file = await get_db_path()
    async with aiosqlite.connect(db_file) as db:
        await db.execute("PRAGMA foreign_keys = ON;")
        db.row_factory = aiosqlite.Row
        yield db
