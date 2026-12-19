
from pathlib import Path
from collections import defaultdict
from typing import Optional
from datetime import datetime
import sqlite3
import json
import time
import uuid

import joblib
import numpy as np

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from heatmap_api import router as heatmap_router


# ============================================================
# APPLICATION CONFIGURATION
# ============================================================

app = FastAPI(
    title="UX Mind API",
    description="Local Product Analytics and Experience Intelligence",
    version="0.3.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent
DB = BASE_DIR / "uxmind.db"
MODEL_PATH = BASE_DIR / "models" / "friction.joblib"

# Load the ML model if available.
model = None

if MODEL_PATH.exists():
    try:
        model = joblib.load(MODEL_PATH)
        print("[UX Mind] ML model loaded successfully.")
    except Exception as error:
        print(f"[UX Mind] Model loading failed: {error}")
        model = None
else:
    print("[UX Mind] Model not found. Using fallback scoring.")


# ============================================================
# DATABASE
# ============================================================

def db():
    connection = sqlite3.connect(DB)
    connection.row_factory = sqlite3.Row

    connection.execute("""
        CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            name TEXT,
            url TEXT
        )
    """)

    connection.execute("""
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project TEXT,
            session TEXT,
            kind TEXT,
            page TEXT,
            ts INTEGER,
            meta TEXT
        )
    """)

    connection.execute("""
        INSERT OR IGNORE INTO projects
        VALUES (
            'demo-project',
            'Demo Store',
            'http://localhost:5500'
        )
    """)

    connection.commit()
    return connection


# ============================================================
# REQUEST MODELS
# ============================================================

class Event(BaseModel):
    project_id: str
    session_id: str
    event_type: str
    page_path: str = "/"
    timestamp: Optional[int] = None
    metadata: dict = Field(default_factory=dict)


class Project(BaseModel):
    name: str
    website_url: str = "http://localhost"


# ============================================================
# BASIC ROUTES
# ============================================================

@app.get("/")
def home():
    return {
        "name": "UX Mind",
        "status": "running",
        "version": "0.3.0",
        "docs": "/docs"
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "database": DB.exists(),
        "model_loaded": model is not None
    }


# ============================================================
# TRACKING SDK
# ============================================================

@app.get("/sdk/uxmind.js")
def tracking_sdk():
    sdk_path = BASE_DIR.parent / "sdk" / "uxmind.js"

    if not sdk_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Tracking SDK not found"
        )

    return FileResponse(
        sdk_path,
        media_type="application/javascript"
    )


@app.get("/sdk/heatmap.js")
def serve_heatmap_sdk():
    sdk_path = BASE_DIR.parent / "sdk" / "heatmap.js"

    if not sdk_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Heatmap SDK not found"
        )

    return FileResponse(
        sdk_path,
        media_type="application/javascript"
    )


# ============================================================
# PROJECT APIs
# ============================================================

@app.get("/api/projects")
def get_projects():
    connection = db()

    try:
        rows = [
            dict(row)
            for row in connection.execute(
                "SELECT * FROM projects ORDER BY name"
            )
        ]
        return rows
    finally:
        connection.close()


@app.post("/api/projects")
def create_project(project: Project):
    connection = db()

    project_id = "p_" + uuid.uuid4().hex[:9]

    try:
        connection.execute(
            """
            INSERT INTO projects (id, name, url)
            VALUES (?, ?, ?)
            """,
            (
                project_id,
                project.name,
                project.website_url
            )
        )

        connection.commit()

        return {
            "id": project_id,
            "name": project.name,
            "website_url": project.website_url
        }

    finally:
        connection.close()


# ============================================================
# HEATMAP ROUTER
# ============================================================

# Keeps the existing heatmap API endpoints.
app.include_router(heatmap_router)


# ============================================================
# EVENT INGESTION
# ============================================================

@app.post("/api/events")
def ingest(event: Event):
    connection = db()

    timestamp = event.timestamp or int(time.time())

    try:
        connection.execute(
            """
            INSERT INTO events (
                project,
                session,
                kind,
                page,
                ts,
                meta
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                event.project_id,
                event.session_id,
                event.event_type,
                event.page_path,
                timestamp,
                json.dumps(event.metadata)
            )
        )

        connection.commit()

        return {
            "accepted": True,
            "session_id": event.session_id,
            "event_type": event.event_type
        }

    finally:
        connection.close()


# ============================================================
# DATABASE HELPERS
# ============================================================

def records(project_id="demo-project"):
    connection = db()

    try:
        rows = [
            dict(row)
            for row in connection.execute(
                """
                SELECT *
                FROM events
                WHERE project = ?
                ORDER BY ts ASC, id ASC
                """,
                (project_id,)
            )
        ]

        return rows

    finally:
        connection.close()


def safe_metadata(event):
    try:
        value = json.loads(event.get("meta") or "{}")

        if isinstance(value, dict):
            return value

        return {}

    except (ValueError, TypeError, AttributeError):
        return {}


def safe_int(value, default=0):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


# ============================================================
# REPEATED CLICK DETECTION
# ============================================================

def get_click_target(event):
    """
    Creates a consistent target identifier from click metadata.

    Does not collect form values or editable content.
    """

    metadata = safe_metadata(event)

    target_text = (
        metadata.get("element_text")
        or metadata.get("target_text")
        or metadata.get("element_id")
        or metadata.get("target")
        or metadata.get("element_tag")
        or "unknown"
    )

    element_tag = metadata.get("element_tag", "")

    return (
        str(event.get("page", "")),
        str(element_tag).strip().lower(),
        str(target_text).strip().lower()
    )


def detect_repeated_clicks(events, window_seconds=2):
    """
    Detects repeated clicks on the same target within a short
    time window.

    This is a heuristic interaction signal, not proof of
    frustration or user intent.
    """

    clicks = []

    for event in events:
        if event["kind"] != "click":
            continue

        metadata = safe_metadata(event)

        # Respect SDK-provided explicit rage-click markers.
        explicitly_marked = bool(
            metadata.get("rage_click", False)
        )

        clicks.append({
            "event_id": event["id"],
            "timestamp": event["ts"],
            "page": event["page"],
            "target": get_click_target(event),
            "target_text": (
                metadata.get("element_text")
                or metadata.get("target_text")
                or metadata.get("element_id")
                or metadata.get("element_tag")
                or "Unknown target"
            ),
            "explicitly_marked": explicitly_marked
        })

    detected = {}

    # Explicit SDK markers are retained.
    for click in clicks:
        if click["explicitly_marked"]:
            detected[click["event_id"]] = click

    # Detect two or more clicks on the same target
    # inside the configured time window.
    for index, click in enumerate(clicks):

        matching_clicks = [
            other
            for other in clicks
            if (
                other["target"] == click["target"]
                and abs(
                    other["timestamp"] - click["timestamp"]
                ) <= window_seconds
            )
        ]

        if len(matching_clicks) >= 2:
            for item in matching_clicks:
                detected[item["event_id"]] = item

    return list(detected.values())


# ============================================================
# SESSION SCORING
# ============================================================

def calculate_session_score(events):
    if not events:
        return {
            "clicks": 0,
            "rage": 0,
            "duration": 0,
            "navigation": 0,
            "errors": 0,
            "risk_score": 0,
            "reasons": ["No activity recorded"]
        }

    events = sorted(
        events,
        key=lambda event: (event["ts"], event["id"])
    )

    kinds = [event["kind"] for event in events]
    metadata = [safe_metadata(event) for event in events]

    clicks = kinds.count("click")

    repeated_clicks = detect_repeated_clicks(events)
    rage = len(repeated_clicks)

    duration = min(
        3600,
        max(0, events[-1]["ts"] - events[0]["ts"])
    )

    navigation = kinds.count("pageview")

    errors = sum(
        1
        for item in metadata
        if bool(item.get("form_error", False))
    )

    features = {
        "clicks": clicks,
        "rage": rage,
        "duration": duration,
        "navigation": navigation,
        "errors": errors
    }

    feature_order = [
        "clicks",
        "rage",
        "duration",
        "navigation",
        "errors"
    ]

    X = np.array([[
        features[key]
        for key in feature_order
    ]])

    # --------------------------------------------------------
    # ML MODEL PREDICTION
    # --------------------------------------------------------

    score = None

    if model is not None:
        try:
            probabilities = model.predict_proba(X)[0]

            classes = list(model.classes_)

            # Locate the positive class when available.
            if 1 in classes:
                positive_index = classes.index(1)
            else:
                positive_index = len(probabilities) - 1

            score = float(probabilities[positive_index])

        except Exception as error:
            print(
                f"[UX Mind] ML prediction failed: {error}"
            )

    # --------------------------------------------------------
    # FALLBACK SCORING
    # --------------------------------------------------------

    if score is None:
        score = min(
            0.99,
            rage * 0.20
            + errors * 0.20
            + max(0, duration - 40) / 250
            + navigation * 0.04
        )

    score = max(0.0, min(1.0, score))

    reasons = []

    if rage:
        reasons.append("Repeated clicks")

    if errors:
        reasons.append("Form errors")

    if duration > 60:
        reasons.append("Long session duration")

    if navigation > 4:
        reasons.append("Frequent navigation")

    return {
        **features,
        "risk_score": round(score * 100, 1),
        "reasons": reasons or [
            "No strong friction indicators"
        ]
    }


# ============================================================
# SESSION BUILDER
# ============================================================

def build_sessions(rows):
    grouped = defaultdict(list)

    for event in rows:
        grouped[event["session"]].append(event)

    output = []

    for session_id, events in grouped.items():

        events.sort(
            key=lambda event: (event["ts"], event["id"])
        )

        score = calculate_session_score(events)

        pageview_count = sum(
            1 for event in events
            if event["kind"] == "pageview"
        )

        click_count = sum(
            1 for event in events
            if event["kind"] == "click"
        )

        unique_pages = list(dict.fromkeys(
            event["page"] for event in events
        ))

        output.append({
            "session_id": session_id,

            "first_activity": events[0]["ts"],
            "last_activity": events[-1]["ts"],

            "duration_seconds": score["duration"],

            "event_count": len(events),
            "pageview_count": pageview_count,
            "click_count": click_count,

            "page_count": len(unique_pages),
            "pages": unique_pages,

            "last_page": events[-1]["page"],

            "risk_score": score["risk_score"],

            "label": (
                "Review interaction"
                if score["risk_score"] >= 50
                else "No strong signal"
            ),

            "reasons": score["reasons"]
        })

    return output


# ============================================================
# FRICTION ANALYSIS
# ============================================================

def build_friction_report(project_id="demo-project"):
    rows = records(project_id)

    grouped = defaultdict(list)

    for event in rows:
        grouped[event["session"]].append(event)

    report = []

    for session_id, events in grouped.items():

        events.sort(
            key=lambda event: (event["ts"], event["id"])
        )

        score = calculate_session_score(events)

        kinds = [
            event["kind"]
            for event in events
        ]

        metadata = [
            safe_metadata(event)
            for event in events
        ]

        click_count = kinds.count("click")
        pageview_count = kinds.count("pageview")

        repeated_clicks = detect_repeated_clicks(events)
        rage_click_count = len(repeated_clicks)

        form_error_events = [
            event
            for event, item in zip(events, metadata)
            if bool(item.get("form_error", False))
        ]

        form_error_count = len(form_error_events)

        duration = max(
            0,
            events[-1]["ts"] - events[0]["ts"]
        )

        signals = []

        # ----------------------------------------------------
        # SIGNAL 1: REPEATED CLICKS
        # ----------------------------------------------------

        if rage_click_count > 0:

            signals.append({
                "type": "Repeated clicks",
                "category": "interaction",
                "severity": (
                    "high"
                    if rage_click_count >= 4
                    else "medium"
                ),
                "count": rage_click_count,

                "description": (
                    "Multiple clicks were recorded on the same "
                    "target within a short time window. "
                    "Review the target and surrounding interaction."
                ),

                "evidence": [
                    {
                        "page": item["page"],
                        "timestamp": item["timestamp"],
                        "event": "repeated_click",
                        "target": item["target_text"]
                    }
                    for item in repeated_clicks
                ]
            })

        # ----------------------------------------------------
        # SIGNAL 2: FORM ERRORS
        # ----------------------------------------------------

        if form_error_count > 0:

            signals.append({
                "type": "Form errors",
                "category": "form",
                "severity": "high",
                "count": form_error_count,

                "description": (
                    "The tracking data contains form-error "
                    "signals. Review validation messages and "
                    "the affected form."
                ),

                "evidence": [
                    {
                        "page": event["page"],
                        "timestamp": event["ts"],
                        "event": "form_error"
                    }
                    for event in form_error_events
                ]
            })

        # ----------------------------------------------------
        # SIGNAL 3: LONG SESSION
        # ----------------------------------------------------

        if duration > 60:

            signals.append({
                "type": "Long session",
                "category": "duration",
                "severity": "medium",
                "count": 1,

                "description": (
                    "The session lasted longer than 60 seconds. "
                    "Long duration alone does not prove friction."
                ),

                "evidence": [{
                    "page": events[-1]["page"],
                    "timestamp": events[-1]["ts"],
                    "event": "session_duration"
                }]
            })

        # ----------------------------------------------------
        # SIGNAL 4: FREQUENT NAVIGATION
        # ----------------------------------------------------

        if pageview_count > 4:

            signals.append({
                "type": "Frequent navigation",
                "category": "navigation",
                "severity": "medium",
                "count": pageview_count,

                "description": (
                    "More than four page views were recorded "
                    "during this session. Review the navigation "
                    "journey for possible unnecessary movement."
                ),

                "evidence": [
                    {
                        "page": event["page"],
                        "timestamp": event["ts"],
                        "event": "pageview"
                    }
                    for event in events
                    if event["kind"] == "pageview"
                ]
            })

        # ----------------------------------------------------
        # SIGNAL 5: HIGH CLICK ACTIVITY
        # ----------------------------------------------------

        if click_count >= 10 and rage_click_count == 0:

            signals.append({
                "type": "High click activity",
                "category": "interaction",
                "severity": "low",
                "count": click_count,

                "description": (
                    "Many clicks were recorded. Review the "
                    "interaction context before treating this "
                    "as a usability problem."
                ),

                "evidence": [
                    {
                        "page": event["page"],
                        "timestamp": event["ts"],
                        "event": "click"
                    }
                    for event in events
                    if event["kind"] == "click"
                ]
            })

        # ----------------------------------------------------
        # RISK CATEGORIZATION
        # ----------------------------------------------------

        risk = score["risk_score"]

        if risk >= 60:
            risk_level = "high"
        elif risk >= 25:
            risk_level = "medium"
        else:
            risk_level = "low"

        # ----------------------------------------------------
        # SESSION REPORT
        # ----------------------------------------------------

        report.append({
            "session_id": session_id,

            "first_activity": events[0]["ts"],
            "last_activity": events[-1]["ts"],

            "duration_seconds": duration,

            "event_count": len(events),
            "pageview_count": pageview_count,
            "click_count": click_count,

            "pages": list(dict.fromkeys(
                event["page"] for event in events
            )),

            "risk_score": risk,
            "risk_level": risk_level,

            "signals": signals,
            "signal_count": len(signals),

            "reasons": score["reasons"]
        })

    report.sort(
        key=lambda item: item["risk_score"],
        reverse=True
    )

    return report


# ============================================================
# FRICTION ANALYSIS API
# ============================================================

@app.get("/api/analytics/friction")
def friction_analysis(
    project_id: str = "demo-project"
):
    report = build_friction_report(project_id)

    return {
        "total_sessions": len(report),

        "high_risk": sum(
            item["risk_level"] == "high"
            for item in report
        ),

        "medium_risk": sum(
            item["risk_level"] == "medium"
            for item in report
        ),

        "low_risk": sum(
            item["risk_level"] == "low"
            for item in report
        ),

        "total_signals": sum(
            item["signal_count"]
            for item in report
        ),

        "sessions": report
    }


@app.get("/api/analytics/friction/{session_id}")
def friction_session_details(
    session_id: str,
    project_id: str = "demo-project"
):
    report = build_friction_report(project_id)

    for item in report:
        if item["session_id"] == session_id:
            return item

    raise HTTPException(
        status_code=404,
        detail="Friction analysis for this session was not found"
    )


# ============================================================
# OVERVIEW API
# ============================================================

@app.get("/api/analytics/overview")
def overview(project_id: str = "demo-project"):

    rows = records(project_id)
    session_list = build_sessions(rows)

    pages = defaultdict(int)
    event_types = defaultdict(int)

    for event in rows:
        pages[event["page"]] += 1
        event_types[event["kind"]] += 1

    average_risk = (
        round(
            sum(
                item["risk_score"]
                for item in session_list
            ) / len(session_list),
            1
        )
        if session_list
        else 0
    )

    return {
        "total_events": len(rows),

        "total_sessions": len(session_list),

        "high_friction": sum(
            item["risk_score"] >= 60
            for item in session_list
        ),

        "average_risk": average_risk,

        "top_pages": [
            {
                "page": key,
                "events": value
            }
            for key, value in sorted(
                pages.items(),
                key=lambda item: -item[1]
            )[:6]
        ],

        "event_breakdown": [
            {
                "event": key,
                "count": value
            }
            for key, value in event_types.items()
        ]
    }


# ============================================================
# SESSIONS EXPLORER API
# ============================================================

@app.get("/api/analytics/sessions")
def get_sessions(
    project_id: str = "demo-project",
    search: Optional[str] = None,
    min_risk: Optional[float] = None,
    sort_by: str = "risk"
):
    result = build_sessions(records(project_id))

    # Search by session ID or page.
    if search:
        query = search.lower().strip()

        result = [
            item
            for item in result
            if (
                query in item["session_id"].lower()
                or any(
                    query in page.lower()
                    for page in item["pages"]
                )
            )
        ]

    # Filter by minimum risk.
    if min_risk is not None:
        result = [
            item
            for item in result
            if item["risk_score"] >= min_risk
        ]

    # Sort sessions.
    if sort_by == "events":
        result.sort(
            key=lambda item: -item["event_count"]
        )

    elif sort_by == "recent":
        result.sort(
            key=lambda item: -item["last_activity"]
        )

    else:
        result.sort(
            key=lambda item: -item["risk_score"]
        )

    return result


# ============================================================
# SESSION DETAILS AND ACTIVITY TIMELINE
# ============================================================

@app.get("/api/analytics/sessions/{session_id}")
def get_session_details(
    session_id: str,
    project_id: str = "demo-project"
):
    rows = [
        event
        for event in records(project_id)
        if event["session"] == session_id
    ]

    if not rows:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    rows.sort(
        key=lambda event: (event["ts"], event["id"])
    )

    summary = build_sessions(rows)[0]

    timeline = []

    for event in rows:
        timeline.append({
            "event_id": event["id"],
            "event_type": event["kind"],
            "page": event["page"],
            "timestamp": event["ts"],
            "metadata": safe_metadata(event)
        })

    return {
        "session": summary,
        "timeline": timeline
    }


# ============================================================
# SESSION STATISTICS
# ============================================================

@app.get("/api/analytics/sessions-summary")
def sessions_summary(
    project_id: str = "demo-project"
):
    result = build_sessions(records(project_id))

    total = len(result)

    return {
        "total_sessions": total,

        "total_events": sum(
            item["event_count"]
            for item in result
        ),

        "total_pageviews": sum(
            item["pageview_count"]
            for item in result
        ),

        "total_clicks": sum(
            item["click_count"]
            for item in result
        ),

        "average_duration": (
            round(
                sum(
                    item["duration_seconds"]
                    for item in result
                ) / total,
                1
            )
            if total
            else 0
        ),

        "flagged_sessions": sum(
            item["risk_score"] >= 50
            for item in result
        )
    }


# ============================================================
# BASIC HEATMAP SUMMARY
# ============================================================

@app.get("/api/analytics/heatmaps")
def heat(project_id: str = "demo-project"):

    counts = defaultdict(int)

    for event in records(project_id):
        if event["kind"] == "click":
            counts[event["page"]] += 1

    return [
        {
            "page": page,
            "clicks": clicks
        }
        for page, clicks in counts.items()
    ]


# ============================================================
# STARTUP
# ============================================================

@app.on_event("startup")
def startup_event():
    connection = db()
    connection.close()

    print("--------------------------------------")
    print(" UX MIND API")
    print("--------------------------------------")
    print(f" Database: {DB}")
    print(f" ML Model: {'Loaded' if model is not None else 'Fallback'}")
    print(" API: http://127.0.0.1:8000")
    print(" Docs: http://127.0.0.1:8000/docs")
    print("--------------------------------------")


# ============================================================
# AI EXPERIENCE INSIGHTS
# Local evidence-based insights. No cloud API or paid AI service.
# ============================================================

def build_experience_insights(project_id="demo-project"):
    rows = records(project_id)
    grouped = defaultdict(list)
    page_stats = defaultdict(lambda: {
        "events": 0,
        "pageviews": 0,
        "clicks": 0,
        "sessions": set(),
        "repeated_clicks": 0,
        "form_errors": 0,
    })
    repeated_targets = defaultdict(lambda: defaultdict(int))

    for event in rows:
        page = event.get("page") or "/"
        stat = page_stats[page]
        stat["events"] += 1
        stat["sessions"].add(event.get("session"))
        if event.get("kind") == "pageview":
            stat["pageviews"] += 1
        elif event.get("kind") == "click":
            stat["clicks"] += 1
        if safe_metadata(event).get("form_error"):
            stat["form_errors"] += 1
        grouped[event.get("session")].append(event)

    for session_events in grouped.values():
        for click in detect_repeated_clicks(session_events):
            page = click["page"] or "/"
            page_stats[page]["repeated_clicks"] += 1
            repeated_targets[page][click["target_text"]] += 1

    pages = []
    recommendations = []

    for page, stat in page_stats.items():
        repeat_count = stat["repeated_clicks"]
        error_count = stat["form_errors"]
        pageviews = stat["pageviews"]
        clicks = stat["clicks"]
        session_count = len(stat["sessions"])

        evidence = []
        if repeat_count:
            evidence.append(f"{repeat_count} repeated-click events")
        if error_count:
            evidence.append(f"{error_count} form-error markers")
        if pageviews:
            evidence.append(f"{pageviews} page views")
        if clicks:
            evidence.append(f"{clicks} clicks across {session_count} sessions")

        opportunity_score = min(
            100,
            repeat_count * 25 + error_count * 30
            + (15 if pageviews >= 5 and clicks == 0 else 0),
        )
        pages.append({
            "page": page,
            "event_count": stat["events"],
            "pageview_count": pageviews,
            "click_count": clicks,
            "session_count": session_count,
            "repeated_click_count": repeat_count,
            "form_error_count": error_count,
            "opportunity_score": opportunity_score,
            "evidence": evidence,
        })

        if repeat_count:
            top_targets = sorted(
                repeated_targets[page].items(), key=lambda item: -item[1]
            )[:3]
            target_summary = ", ".join(
                f"{name} ({count})" for name, count in top_targets
            ) or "Unidentified control"
            recommendations.append({
                "id": f"repeat:{page}",
                "priority": "high" if repeat_count >= 4 else "medium",
                "title": "Investigate repeatedly clicked controls",
                "page": page,
                "recommendation": (
                    "Check whether the control responds immediately, shows a loading "
                    "state, and clearly communicates success or failure."
                ),
                "reason": (
                    f"{repeat_count} repeated-click events were recorded. "
                    f"Observed targets: {target_summary}."
                ),
                "evidence": evidence,
            })

        if error_count:
            recommendations.append({
                "id": f"form-errors:{page}",
                "priority": "high",
                "title": "Review form validation and error messaging",
                "page": page,
                "recommendation": (
                    "Use specific validation messages beside the relevant field, "
                    "explain how to fix the error, and preserve non-sensitive input."
                ),
                "reason": f"{error_count} form-error markers were recorded on this page.",
                "evidence": evidence,
            })

        if pageviews >= 5 and clicks == 0:
            recommendations.append({
                "id": f"engagement:{page}",
                "priority": "low",
                "title": "Review page engagement and next actions",
                "page": page,
                "recommendation": (
                    "Check that the primary next action is visible and that important "
                    "links and buttons are instrumented by the tracking SDK."
                ),
                "reason": (
                    f"{pageviews} page views and no tracked clicks were recorded. "
                    "This may indicate low engagement or missing click instrumentation."
                ),
                "evidence": evidence,
            })

    pages.sort(key=lambda item: (-item["opportunity_score"], -item["event_count"]))
    priority_order = {"high": 0, "medium": 1, "low": 2}
    recommendations.sort(key=lambda item: priority_order[item["priority"]])

    total_repeats = sum(item["repeated_click_count"] for item in pages)
    total_errors = sum(item["form_error_count"] for item in pages)
    sessions = build_sessions(rows)

    if not rows:
        summary = (
            "No interaction data has been recorded yet. Open the demo store and "
            "interact with its controls to generate evidence."
        )
    else:
        summary = (
            f"{len(rows)} events were recorded across {len(sessions)} sessions. "
            f"The data contains {total_repeats} repeated-click events and "
            f"{total_errors} form-error markers."
        )

    return {
        "project_id": project_id,
        "generated_at": int(time.time()),
        "data_status": "available" if rows else "empty",
        "summary": summary,
        "totals": {
            "events": len(rows),
            "sessions": len(sessions),
            "pages": len(page_stats),
            "repeated_clicks": total_repeats,
            "form_errors": total_errors,
        },
        "pages": pages,
        "recommendations": recommendations,
        "methodology": (
            "Insights are generated locally from recorded interaction evidence. "
            "They are heuristic suggestions, not proof of frustration, causality, "
            "or validated AI predictions. Verify them through session review and user research."
        ),
    }


@app.get("/api/analytics/insights")
def experience_insights(project_id: str = "demo-project"):
    return build_experience_insights(project_id)


@app.get("/api/analytics/insights/page/{page_path:path}")
def page_experience_insights(
    page_path: str,
    project_id: str = "demo-project",
):
    normalized_page = "/" + page_path.lstrip("/")
    report = build_experience_insights(project_id)
    for page in report["pages"]:
        if page["page"] == normalized_page:
            return {
                "page": page,
                "recommendations": [
                    item for item in report["recommendations"]
                    if item["page"] == normalized_page
                ],
                "methodology": report["methodology"],
            }
    raise HTTPException(status_code=404, detail="No insight data found for this page")
