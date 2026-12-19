
import os
import sqlite3
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Query, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/heatmaps", tags=["Heatmaps"])

DB_PATH = Path(__file__).resolve().parent / "heatmaps.db"


def get_connection():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS heatmap_clicks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                page_url TEXT NOT NULL,
                page_path TEXT NOT NULL,
                x REAL NOT NULL,
                y REAL NOT NULL,
                viewport_width INTEGER NOT NULL,
                viewport_height INTEGER NOT NULL,
                element_tag TEXT,
                element_text TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_heatmap_page
            ON heatmap_clicks(page_path)
        """)
        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_heatmap_session
            ON heatmap_clicks(session_id)
        """)
        conn.commit()


initialize_database()


class ClickPayload(BaseModel):
    session_id: str = Field(min_length=1, max_length=128)
    page_url: str = Field(min_length=1, max_length=2048)
    page_path: str = Field(min_length=1, max_length=1024)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    viewport_width: int = Field(ge=1, le=20000)
    viewport_height: int = Field(ge=1, le=20000)
    element_tag: Optional[str] = Field(default=None, max_length=40)
    element_text: Optional[str] = Field(default=None, max_length=120)


@router.post("/click")
def record_click(payload: ClickPayload):
    try:
        with get_connection() as conn:
            cursor = conn.execute("""
                INSERT INTO heatmap_clicks (
                    session_id, page_url, page_path, x, y,
                    viewport_width, viewport_height,
                    element_tag, element_text
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                payload.session_id,
                payload.page_url,
                payload.page_path,
                payload.x,
                payload.y,
                payload.viewport_width,
                payload.viewport_height,
                payload.element_tag,
                payload.element_text,
            ))
            conn.commit()

        return {"success": True, "click_id": cursor.lastrowid}
    except sqlite3.Error as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/filters")
def get_filters():
    with get_connection() as conn:
        pages = conn.execute("""
            SELECT page_path, COUNT(*) AS clicks
            FROM heatmap_clicks
            GROUP BY page_path
            ORDER BY clicks DESC
        """).fetchall()

        sessions = conn.execute("""
            SELECT session_id, COUNT(*) AS clicks
            FROM heatmap_clicks
            GROUP BY session_id
            ORDER BY MAX(created_at) DESC
            LIMIT 500
        """).fetchall()

    return {
        "pages": [dict(row) for row in pages],
        "sessions": [dict(row) for row in sessions],
    }


@router.get("/data")
def get_heatmap_data(
    page: str = Query(default="all", max_length=1024),
    session: str = Query(default="all", max_length=128),
):
    conditions = []
    values = []

    if page != "all":
        conditions.append("page_path = ?")
        values.append(page)

    if session != "all":
        conditions.append("session_id = ?")
        values.append(session)

    where_clause = (
        "WHERE " + " AND ".join(conditions)
        if conditions else ""
    )

    with get_connection() as conn:
        rows = conn.execute(f"""
            SELECT id, session_id, page_url, page_path,
                   x, y, viewport_width, viewport_height,
                   element_tag, element_text, created_at
            FROM heatmap_clicks
            {where_clause}
            ORDER BY id DESC
            LIMIT 10000
        """, values).fetchall()

    clicks = [dict(row) for row in rows]

    return {
        "total_clicks": len(clicks),
        "clicks": clicks,
    }


@router.delete("/data")
def clear_heatmap_data(
    page: str = Query(default="all", max_length=1024),
):
    with get_connection() as conn:
        if page == "all":
            conn.execute("DELETE FROM heatmap_clicks")
        else:
            conn.execute(
                "DELETE FROM heatmap_clicks WHERE page_path = ?",
                (page,),
            )
        conn.commit()

    return {"success": True}
