# Pit Wall Memory — Build Guide

**Hackathon:** The Hangover Part AI (WeMakeDevs × Cognee), Jun 29 – Jul 5, 2026
**Project:** A race-strategy memory layer for F1, built on Cognee's hybrid graph-vector store.

This guide is sequenced day by day against the hackathon window. Adjust pacing if you have teammates splitting work in parallel.

---

## 0. Stack

| Layer | Choice | Why |
|---|---|---|
| Memory layer | **Cognee** (`pip install cognee`) | Required by the hackathon. v1.0's `remember()` / `recall()` / `improve()` / `forget()` API maps directly onto your lifecycle story. |
| Data source | **FastF1** (`pip install fastf1`) | Real F1 timing data — laps, stints, tire compounds, weather, pit stops, track status — as pandas DataFrames. No data-collection step needed. |
| Backend | **FastAPI** | You already know it from AI Research Hub. Wraps Cognee calls as endpoints. |
| Frontend | **Next.js** | Reuse your existing React/Next stack. Keep it to one dashboard page — don't over-scope the UI. |
| LLM/embeddings | OpenAI key (or Cognee Cloud free dev plan, code `COGNEE-35`) | See setup below for both paths. |

Two prize tracks exist — **Best Use of Open Source** (self-hosted Cognee) and **Best Use of Cognee Cloud**. Pick self-hosted as primary, since it pairs naturally with the open-source PR work you're already doing on the Cognee repo. If you have spare time on Day 5, showing the same project running against Cognee Cloud via a config swap is a cheap stretch flex — but don't burn core hours on it.

---

## 1. Architecture

```
FastF1 (real race data)
      │
      ▼
ingest.py  ──remember()──►  Cognee (graph + vector store)
                                   │
FastAPI endpoints  ◄──recall()────┘
      │            ◄──improve()───┘  (post-race feedback loop)
      │            ──forget()────►  (prune noise)
      ▼
Next.js dashboard (race selector, query box, strategy timeline)
```

Everything in your project should funnel through these four calls. Judges score "Best Use of Cognee" directly — don't let any data flow bypass the lifecycle API.

---

## Day 0 (Jun 29) — Setup

```bash
mkdir pitwall-memory && cd pitwall-memory
python -m venv venv && source venv/bin/activate
pip install cognee fastf1 fastapi uvicorn python-dotenv pandas
```

`.env` (self-hosted path, simplest for a hackathon — local SQLite + LanceDB + graph store, all file-based, zero extra infra):

```dotenv
LLM_PROVIDER=openai
LLM_MODEL=openai/gpt-4o-mini
LLM_API_KEY=your_openai_key
EMBEDDING_PROVIDER=openai
EMBEDDING_MODEL=openai/text-embedding-3-large
```

If you don't want to burn your own OpenAI credits, sign up at platform.cognee.ai and use code `COGNEE-35` for the free Developer plan, then point Cognee at the cloud client instead — useful as a fallback if you hit rate limits mid-hackathon.

Pick 4–6 historical races that give you *contrast* in your dataset — this matters more than volume, since your demo query needs real variation to look impressive:
- At least one wet race (rain mid-session)
- At least one race with a safety car / red flag
- A couple of dry, uneventful races as a baseline
- Ideally the same track twice in different conditions (this is exactly what makes "what did we do last time it rained here" a real query, not a scripted one)

```python
import fastf1
fastf1.Cache.enable_cache('./f1_cache')
# sanity check
session = fastf1.get_session(2024, 'Silverstone', 'R')
session.load(weather=True, messages=True)
print(session.laps.head())
```

---

## Day 1 (Jun 30) — Ingestion pipeline (`remember()`)

The core skill here: turn DataFrame rows into short, clean natural-language facts — Cognee's graph extraction quality depends on how well-formed your input sentences are. Don't dump raw CSVs in; write one fact per meaningful event.

```python
# ingest.py
import asyncio
import fastf1
import cognee

fastf1.Cache.enable_cache('./f1_cache')
DATASET = "pitwall_memory"

async def ingest_race(year, gp, session_type='R'):
    session = fastf1.get_session(year, gp, session_type)
    session.load(weather=True, messages=True)

    await cognee.remember(
        f"{gp} {year} ({session_type}) was held at {session.event['Location']}, "
        f"{session.event['Country']}, over {int(session.laps['LapNumber'].max())} laps.",
        dataset_name=DATASET,
    )

    # Stint-level strategy facts
    for drv in session.drivers:
        laps = session.laps.pick_drivers(drv)
        if laps.empty:
            continue
        driver_name = laps.iloc[0]['Driver']
        for stint_num, stint_laps in laps.groupby('Stint'):
            compound = stint_laps.iloc[0]['Compound']
            lap_start = int(stint_laps['LapNumber'].min())
            lap_end = int(stint_laps['LapNumber'].max())
            avg_pace = stint_laps['LapTime'].mean()
            await cognee.remember(
                f"In the {year} {gp} race, {driver_name} ran {compound} tires "
                f"from lap {lap_start} to lap {lap_end}, averaging {avg_pace}.",
                dataset_name=DATASET,
            )

    # Weather facts — only emit when something notable happened
    weather = session.weather_data
    if weather is not None and weather['Rainfall'].any():
        await cognee.remember(
            f"Rainfall was recorded during the {year} {gp} race.",
            dataset_name=DATASET,
        )

    # Race control messages (safety cars, flags, incidents) — check the exact
    # message text/codes in session.race_control_messages for your FastF1 version
    if session.race_control_messages is not None:
        for _, row in session.race_control_messages.iterrows():
            msg = str(row.get('Message', ''))
            if any(k in msg.upper() for k in ['SAFETY CAR', 'RED FLAG', 'VIRTUAL SAFETY CAR']):
                await cognee.remember(
                    f"During the {year} {gp} race: {msg}",
                    dataset_name=DATASET,
                )

if __name__ == "__main__":
    races = [(2024, 'Silverstone'), (2025, 'Silverstone'), (2024, 'Spa'), (2025, 'Singapore')]
    for year, gp in races:
        asyncio.run(ingest_race(year, gp))
```

End of Day 1: run it, then sanity-check with one manual `cognee.recall()` call before building anything on top.

---

## Day 2 (Jul 1) — Recall layer (`recall()`)

Wrap it in FastAPI so the frontend (and your demo) can hit it directly:

```python
# main.py
from fastapi import FastAPI
import cognee

app = FastAPI()
DATASET = "pitwall_memory"

@app.get("/recall")
async def recall(query: str):
    results = await cognee.recall(query, dataset_name=DATASET)
    return {"query": query, "results": [str(r) for r in results]}
```

Now build and test your **signature demo queries** — the ones that are impossible without graph traversal, not just vector similarity:

- "What tire did we run last time it rained at Silverstone?"
- "Which races had a safety car, and what strategy calls followed?"
- "Compare tire strategy at Silverstone in 2024 versus 2025."

If a query comes back vague or wrong, the fix is almost always upstream — go back and write clearer atomic facts in `ingest.py`, don't try to patch it at the recall layer.

---

## Day 3 (Jul 2) — Feedback loop (`improve()` / memify)

This is the "self-improving agent" angle most teams will skip. Log how a strategy call actually played out, then run `improve()` so future recalls weight proven-good calls higher:

```python
@app.post("/log-outcome")
async def log_outcome(call_description: str, outcome: str):
    await cognee.remember(
        f"Strategy call: {call_description}. Outcome: {outcome}.",
        dataset_name=DATASET,
    )
    await cognee.improve()
    return {"status": "logged"}
```

Example call: `call_description="Switched to intermediates on lap 23 at Silverstone under light rain"`, `outcome="Gained 2 positions"`. Log a handful of these across your ingested races so the loop has something real to show in the demo — one good before/after recall comparison is worth more than a paragraph explaining the concept.

---

## Day 4 (Jul 3) — Pruning (`forget()`) + dashboard

```python
@app.delete("/forget")
async def forget_dataset(dataset_name: str = DATASET):
    await cognee.forget(dataset=dataset_name)
    return {"status": "pruned"}
```

Use it to prune something real and show it in the demo — e.g. drop practice-session noise or a false-alarm incident flag — not just an empty function call. Almost nobody else will demonstrate this; it's free differentiation.

**Dashboard** (Next.js, single page is enough):
- Race selector (dropdown of ingested races)
- A query box that hits `/recall` and renders the answer
- A simple stint timeline per race — tire compound as colored bars across the lap range, reusing the visual language from your F1 Telemetry Visualization Engine
- Keep it editorial: no chat bubbles, no neon. A clean strip chart + a clear answer panel reads as "tool," not "wrapper."

---

## Day 5 (Jul 4) — README, demo script, polish

Your README should state, in order: the problem (one line, mirroring "Doug is the groom, the wedding is Sunday"), the solution, which Cognee lifecycle calls you use and where, and how to run it locally.

Demo script (aim for under 3 minutes):
1. One-line problem statement.
2. Show `remember()` ingesting a race (just the terminal output, fast).
3. Run your best `recall()` query live — the rain/Silverstone comparison is your hero moment.
4. Show one `improve()` outcome changing a future recall ranking.
5. Show one `forget()` call pruning something, on screen.
6. Close on the dashboard, 5 seconds, no narration needed if it's clean.

Also write the **blog post** for the Side Track (Best Blogs prize) now, while the build is fresh — it's the same narrative as your README, expanded with your actual build journey.

---

## Day 6 (Jul 5) — Submission day

- [ ] End-to-end test: ingest → recall → improve → forget, no errors
- [ ] README complete with setup instructions
- [ ] Disclose any AI assistant use in the submission (required by Rule 8 — non-disclosure is disqualifying)
- [ ] Demo video recorded and linked
- [ ] Submit before the deadline
- [ ] Post progress on socials, tag @wemakedevs and @cognee_ (Social Buzz side track)
- [ ] If you still have open PRs on the Cognee repo, get them in — separate $100/PR prize pool, capped at 5 per person

---

## Notes
- Check the exact column names/status codes in your installed FastF1 version (`session.race_control_messages`, track status codes) before relying on them verbatim — APIs shift between versions, and the pattern above matters more than the exact field names.
- If `recall()` answers feel shallow, that's almost always an ingestion problem (facts too vague or too dense), not a recall problem — iterate `ingest.py` first.
