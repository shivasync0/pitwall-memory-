"""
main.py — FastAPI layer wrapping Cognee's memory lifecycle for the
Pit Wall Memory dashboard.

Run: uvicorn main:app --reload
"""
import os
# Set Cognee system directory to project-root .cognee_system.
# Works on both Windows (local) and Linux (Railway) — no hardcoded path needed.
os.environ.setdefault(
    "SYSTEM_ROOT_DIRECTORY",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), ".cognee_system")
)
from dotenv import load_dotenv
from pathlib import Path

load_dotenv()
import cognee  # noqa: E402
from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from pydantic import BaseModel  # noqa: E402
import fastf1  # noqa: E402
import fastf1.plotting  # noqa: E402

# Enable FastF1 Cache
CACHE_DIR = Path(__file__).parent / "f1_cache"
CACHE_DIR.mkdir(exist_ok=True)
fastf1.Cache.enable_cache(str(CACHE_DIR))

app = FastAPI(title="Pit Wall Memory API")
DATASET = "pitwall_memory"

# CORS Setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class OutcomeLog(BaseModel):
    call_description: str
    outcome: str

@app.get("/")
async def root():
    return {"status": "Pit Wall Memory API is running"}

@app.get("/races")
async def list_races():
    return [
        {"id": "2024-british", "year": 2024, "gp": "British Grand Prix", "name": "2024 British Grand Prix"},
        {"id": "2025-british", "year": 2025, "gp": "British Grand Prix", "name": "2025 British Grand Prix"},
        {"id": "2024-belgian", "year": 2024, "gp": "Belgian Grand Prix", "name": "2024 Belgian Grand Prix"}
    ]

def _get_team_color(team_name: str, session) -> str:
    """Safely retrieve team hex color from FastF1, fallback to grey."""
    try:
        color = fastf1.plotting.get_team_color(team_name, session=session)
        # Ensure it's a proper hex string
        if color and str(color).startswith("#"):
            return str(color)
        return f"#{str(color)}" if color else "#888888"
    except Exception:
        return "#888888"

@app.get("/race-data")
async def get_race_data(year: int, gp: str):
    """Retrieve stint telemetry and metadata for the timeline visualization."""
    try:
        session = fastf1.get_session(year, gp, "R")
        session.load(weather=True, telemetry=True)
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Failed to load F1 session: {str(e)}")

    total_laps = int(session.laps["LapNumber"].max()) if not session.laps.empty else 0
    weather = session.weather_data
    rainfall = bool(weather["Rainfall"].any()) if (weather is not None and not weather.empty) else False

    # ── Build driver → team mapping ───────────────────────────────────────────
    driver_team: dict = {}   # {driver_code: team_color}
    driver_team_name: dict = {}  # {driver_code: team_name}

    for drv in session.drivers:
        laps = session.laps.pick_drivers(drv)
        if laps.empty:
            continue
        driver_code = str(laps.iloc[0]["Driver"])
        try:
            team_name = str(laps.iloc[0]["Team"])
        except Exception:
            team_name = "Unknown"
        color = _get_team_color(team_name, session)
        driver_team[driver_code] = color
        driver_team_name[driver_code] = team_name

    # ── Build stints ──────────────────────────────────────────────────────────
    stints = []
    for drv in session.drivers:
        laps = session.laps.pick_drivers(drv)
        if laps.empty:
            continue
        driver_name = str(laps.iloc[0]["Driver"])
        try:
            team_name = str(laps.iloc[0]["Team"])
        except Exception:
            team_name = "Unknown"
        team_color = _get_team_color(team_name, session)

        for stint_num, stint_laps in laps.groupby("Stint"):
            if stint_laps.empty:
                continue
            compound = str(stint_laps.iloc[0]["Compound"]).upper()
            lap_start = int(stint_laps["LapNumber"].min())
            lap_end = int(stint_laps["LapNumber"].max())
            valid_laps = stint_laps["LapTime"].dropna()
            if not valid_laps.empty:
                avg_pace_seconds = float(valid_laps.mean().total_seconds())
            else:
                avg_pace_seconds = 0.0

            stints.append({
                "driver": driver_name,
                "compound": compound,
                "lap_start": lap_start,
                "lap_end": lap_end,
                "avg_pace_seconds": round(avg_pace_seconds, 2),
                "team": team_name,
                "team_color": team_color,
            })

    # ── Build track outline from fastest lap telemetry ────────────────────────
    track_coords = []
    try:
        fastest_lap = session.laps.pick_fastest()
        telemetry = fastest_lap.get_telemetry()[["X", "Y"]]
        x_vals = telemetry["X"]
        y_vals = telemetry["Y"]
        x_min, x_max = x_vals.min(), x_vals.max()
        y_min, y_max = y_vals.min(), y_vals.max()
        x_range = x_max - x_min or 1
        y_range = y_max - y_min or 1
        # Sample every 5th point
        sampled = telemetry.iloc[::5]
        track_coords = [
            {
                "x": round(float((row["X"] - x_min) / x_range * 100), 2),
                "y": round(float((row["Y"] - y_min) / y_range * 100), 2),
            }
            for _, row in sampled.iterrows()
        ]
    except Exception as e:
        track_coords = []  # non-fatal — UI handles empty gracefully

    return {
        "race": f"{year} {gp}",
        "stints": stints,
        "total_laps": total_laps,
        "rainfall": rainfall,
        "driver_team": driver_team,
        "track_coords": track_coords,
    }

@app.get("/recall")
async def recall(query: str):
    """Query the strategy memory."""
    results = await cognee.recall(query, datasets=[DATASET])
    return {"query": query, "results": [str(r) for r in results]}

@app.post("/log-outcome")
async def log_outcome(entry: OutcomeLog):
    """Feed back how a strategy call actually played out, then run improve()."""
    await cognee.remember(
        f"Strategy call: {entry.call_description}. Outcome: {entry.outcome}.",
        dataset_name=DATASET,
    )
    await cognee.improve()
    return {"status": "logged and improved"}

@app.delete("/forget")
async def forget(dataset_name: str = DATASET):
    """Prune a dataset."""
    await cognee.forget(dataset=dataset_name)
    return {"status": "pruned", "dataset": dataset_name}
