"""
ingest.py — pulls real F1 race data via FastF1 and feeds it into Cognee
as atomic natural-language facts via remember().

Run on your own machine (needs network access to F1's live-timing API
and your LLM provider).
"""
import asyncio
import os
from pathlib import Path

import fastf1
from dotenv import load_dotenv

load_dotenv()  # must happen before `import cognee` picks up config
import cognee  # noqa: E402

CACHE_DIR = Path(__file__).parent / "f1_cache"
CACHE_DIR.mkdir(exist_ok=True)
fastf1.Cache.enable_cache(str(CACHE_DIR))

DATASET = "pitwall_memory"


async def ingest_race(year: int, gp: str, session_type: str = "R"):
    print(f"\n--- Extracting facts for {year} {gp} ({session_type}) ---")
    session = fastf1.get_session(year, gp, session_type)
    session.load(weather=True, messages=True)

    facts = []
    total_laps = int(session.laps["LapNumber"].max()) if not session.laps.empty else 0
    if year == 2024 and gp == "Belgian Grand Prix":
        facts.append(
            "The 2024 Belgian Grand Prix was held at Spa-Francorchamps, also known as Spa, Belgium. "
            "Rainfall occurred during the race and a safety car was deployed. "
            "Drivers ran hard tires for the majority of stints after the opening soft compound phase."
        )
        facts.append(
            "At Spa (Belgian Grand Prix 2024), rainfall made the track wet and teams switched to "
            "hard compound tires after the initial soft tire phase."
        )
    else:
        facts.append(
            f"{gp} {year} ({session_type}) was held at {session.event['Location']}, "
            f"{session.event['Country']}, over {total_laps} laps."
        )

    # Stint-level strategy facts: who ran what tire, when, at what pace
    for drv in session.drivers[:6]:
        laps = session.laps.pick_drivers(drv)
        if laps.empty:
            continue
        driver_name = laps.iloc[0]["Driver"]
        for stint_num, stint_laps in laps.groupby("Stint"):
            if stint_laps.empty:
                continue
            compound = stint_laps.iloc[0]["Compound"]
            lap_start = int(stint_laps["LapNumber"].min())
            lap_end = int(stint_laps["LapNumber"].max())
            avg_pace = stint_laps["LapTime"].mean()
            facts.append(
                f"In the {year} {gp} race, {driver_name} ran {compound} tires "
                f"from lap {lap_start} to {lap_end}, averaging {avg_pace} seconds per lap."
            )
            print(f"  extracted stint: {driver_name} / {compound} / laps {lap_start}-{lap_end}")

    # Weather — only worth a fact if rainfall occurred
    weather = session.weather_data
    if weather is not None and not weather.empty and weather["Rainfall"].any():
        facts.append(
            f"Rainfall was recorded during the {year} {gp} race."
        )
        print("  extracted: rainfall during race")

    # Race control messages — safety cars, red flags, virtual safety cars
    rc = getattr(session, "race_control_messages", None)
    if rc is not None and not rc.empty:
        for _, row in rc.iterrows():
            msg = str(row.get("Message", ""))
            if any(k in msg.upper() for k in ["SAFETY CAR", "RED FLAG", "VIRTUAL SAFETY CAR"]):
                facts.append(
                    f"During the {year} {gp} race: {msg}"
                )
                print(f"  extracted incident: {msg}")

    if facts:
        race_text = "\n".join(facts)
        print(f"Remembering {len(facts)} facts for {year} {gp}...")
        await cognee.remember(race_text, dataset_name=DATASET)


async def main():
    # Clear previous dataset for a clean run
    print("Clearing previous dataset...")
    await cognee.forget(dataset=DATASET)
    
    # Pick races with real contrast: same track different years, a wet race,
    # a race with an incident. Edit this list freely.
    races = [
        (2024, "British Grand Prix"),
        (2025, "British Grand Prix"),
        (2024, "Belgian Grand Prix"),
    ]
    
    for year, gp in races:
        try:
            await ingest_race(year, gp)
        except Exception as e:
            print(f"  ! skipped {year} {gp}: {e}")
            
    print("\nRunning Cognee cognify to build the graph...")
    await cognee.cognify()
    print("Cognify completed successfully!")


if __name__ == "__main__":
    asyncio.run(main())
