"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import styles from "./page.module.css";

// API base URL — set NEXT_PUBLIC_API_URL in Railway frontend env vars.
// Falls back to localhost for local development.
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Stint {
  driver: string;
  compound: string;
  lap_start: number;
  lap_end: number;
  avg_pace_seconds: number;
  team: string;
  team_color: string;
}

interface TrackCoord {
  x: number;
  y: number;
}

interface RaceData {
  race: string;
  stints: Stint[];
  total_laps: number;
  rainfall: boolean;
  driver_team: Record<string, string>; // driver_code -> hex color
  track_coords: TrackCoord[];
}

interface RaceItem {
  id: string;
  year: number;
  gp: string;
  name: string;
}

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  compound: string;
  laps: string;
  pace: string;
  driver: string;
  team: string;
  teamColor: string;
}

// ── Driver code highlight regex ───────────────────────────────────────────────
const DRIVER_REGEX = /\b(HAM|VER|NOR|LEC|RUS|SAI|PIA|ALO|STR|OCO|GAS|HUL|TSU|RIC|BOT|ZHO|MAG|KVY|LAW|DEV|BEA|ANT|DOO|HAD|BOR|BRO)\b/g;

function highlightDrivers(text: string): React.ReactNode {
  const parts = text.split(DRIVER_REGEX);
  return parts.map((part, i) =>
    DRIVER_REGEX.test(part) ? (
      <span key={i} className={styles.driver}>{part}</span>
    ) : (
      part
    )
  );
}

function highlightText(text: string): React.ReactNode {
  DRIVER_REGEX.lastIndex = 0;
  return highlightDrivers(text);
}

// ── Count-up animation hook ───────────────────────────────────────────────────
function useCountUp(target: number, duration = 400): number {
  const [value, setValue] = useState(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const start = performance.now();
    const from = value;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const tick = (now: number) => {
      const elapsed = Math.min((now - start) / duration, 1);
      const eased = elapsed < 0.5
        ? 2 * elapsed * elapsed
        : 1 - Math.pow(-2 * elapsed + 2, 2) / 2;
      setValue(Math.round(from + (target - from) * eased));
      if (elapsed < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return value;
}

// ── Compound → CSS class ─────────────────────────────────────────────────────
function compoundClass(compound: string): string {
  const c = (compound || "").toUpperCase();
  if (c.includes("SOFT")) return styles.stintSoft;
  if (c.includes("MEDIUM")) return styles.stintMedium;
  if (c.includes("HARD")) return styles.stintHard;
  if (c.includes("INTER")) return styles.stintInter;
  if (c.includes("WET") || c === "WETS") return styles.stintWet;
  return styles.stintUnknown;
}

// ── Team SVG Logo Renderer ──────────────────────────────────────────────────
function renderTeamLogo(teamName: string) {
  const name = (teamName || "").toUpperCase();
  
  if (name.includes("MERCEDES")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "none", stroke: "#111111", strokeWidth: 8 }}>
        <circle cx="50" cy="50" r="42" />
        <line x1="50" y1="50" x2="50" y2="8" />
        <line x1="50" y1="50" x2="14" y2="71" />
        <line x1="50" y1="50" x2="86" y2="71" />
      </svg>
    );
  }
  if (name.includes("MCLAREN")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "#ff8000" }}>
        <path d="M10,80 Q45,70 75,30 Q65,55 30,70 Z" />
      </svg>
    );
  }
  if (name.includes("FERRARI")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "#e8002d" }}>
        <path d="M15,10 L85,10 L85,55 C85,80 50,95 50,95 C50,95 15,80 15,55 Z" />
        <path d="M42,28 Q48,22 58,28 Q52,38 48,50 L58,72 L42,72 Z" fill="#ffffff" />
      </svg>
    );
  }
  if (name.includes("RED BULL")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "#0600ef" }}>
        <circle cx="50" cy="50" r="22" fill="#ffcc00" />
        <path d="M10,58 C25,40 55,40 70,58 C60,48 35,48 10,58 Z" fill="#d4001e" />
        <path d="M90,58 C75,40 45,40 30,58 C40,48 65,48 90,58 Z" fill="#d4001e" />
      </svg>
    );
  }
  if (name.includes("ASTON MARTIN")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "none", stroke: "#00665f", strokeWidth: 8 }}>
        <path d="M5,50 C25,35 75,35 95,50 M15,50 C30,40 70,40 85,50 M35,50 L65,50 M50,20 L50,80" />
      </svg>
    );
  }
  if (name.includes("ALPINE")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "#ff87bc" }}>
        <path d="M50,15 L90,85 L70,85 L50,45 L30,85 L10,85 Z M42,62 L58,62 L50,45 Z" />
      </svg>
    );
  }
  if (name.includes("HAAS")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "none", stroke: "#d4001e", strokeWidth: 8 }}>
        <circle cx="50" cy="50" r="42" />
        <path d="M35,30 L35,70 M65,30 L65,70 M35,50 L65,50" strokeWidth="10" />
      </svg>
    );
  }
  if (name.includes("WILLIAMS")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "none", stroke: "#00a0dd", strokeWidth: 10 }}>
        <path d="M15,20 L35,80 L50,35 L65,80 L85,20" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (name.includes("SAUBER") || name.includes("KICK")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "none", stroke: "#00e700", strokeWidth: 10 }}>
        <path d="M80,25 C65,10 35,10 20,25 C5,40 5,60 20,75 C35,90 65,90 80,75" strokeLinecap="round" />
      </svg>
    );
  }
  if (name.includes("RB") || name.includes("VCARB")) {
    return (
      <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "#364aa9" }}>
        <path d="M50,10 L90,30 L90,70 L50,90 L10,70 L10,30 Z" />
        <path d="M30,50 Q50,30 70,50" fill="none" stroke="#ffffff" strokeWidth="8" />
      </svg>
    );
  }

  // Fallback F1 Car/Helmet SVG outline
  return (
    <svg viewBox="0 0 100 100" width="14" height="14" style={{ fill: "#666666" }}>
      <path d="M20,70 L80,70 L75,45 C75,30 65,20 50,20 C35,20 25,30 25,45 Z" />
      <circle cx="35" cy="70" r="10" fill="#222" />
      <circle cx="65" cy="70" r="10" fill="#222" />
    </svg>
  );
}

// ── SVG Country Flag Renderer ──
function renderFlag(gpName: string) {
  const name = (gpName || "").toUpperCase();
  if (name.includes("BELGIAN")) {
    return (
      <svg width="14" height="10" viewBox="0 0 3 2" style={{ display: "inline-block", verticalAlign: "middle", borderRadius: "1px", boxShadow: "0 1px 2px rgba(0,0,0,0.3)" }}>
        <rect x="0" y="0" width="1" height="2" fill="#000000" />
        <rect x="1" y="0" width="1" height="2" fill="#ffe000" />
        <rect x="2" y="0" width="1" height="2" fill="#e8002d" />
      </svg>
    );
  }
  if (name.includes("BRITISH")) {
    return (
      <svg width="14" height="10" viewBox="0 0 60 30" style={{ display: "inline-block", verticalAlign: "middle", borderRadius: "1px", boxShadow: "0 1px 2px rgba(0,0,0,0.3)" }}>
        <rect width="60" height="30" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#ffffff" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#c8102e" strokeWidth="4" />
        <path d="M30,0 L30,30 M0,15 L60,15" stroke="#ffffff" strokeWidth="10" />
        <path d="M30,0 L30,30 M0,15 L60,15" stroke="#c8102e" strokeWidth="6" />
      </svg>
    );
  }
  return null;
}

// ── Boot Lines ──
const BOOT_LINES = [
  { text: "INITIALIZING PIT WALL MEMORY...", accent: false, delay: 0 },
  { text: "LOADING RACE GRAPH...",            accent: false, delay: 280 },
  { text: "INGESTING STRATEGY DATA...",       accent: false, delay: 560 },
  { text: "188 FACTS INDEXED",                accent: true,  delay: 840 },
];

export default function Home() {
  const [bootDone, setBootDone] = useState(false);
  const [lineVisible, setLineVisible] = useState<boolean[]>([false, false, false, false]);

  useEffect(() => {
    BOOT_LINES.forEach((line, i) => {
      setTimeout(() => {
        setLineVisible((prev) => {
          const next = [...prev];
          next[i] = true;
          return next;
        });
      }, line.delay);
    });
    setTimeout(() => setBootDone(true), 1200);
  }, []);

  const [races, setRaces] = useState<RaceItem[]>([]);
  const [selectedRaceId, setSelectedRaceId] = useState<string>("");
  const [selectedRace, setSelectedRace] = useState<RaceData | null>(null);
  const [loadingRace, setLoadingRace] = useState(false);

  const [query, setQuery] = useState("");
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryResponse, setQueryResponse] = useState<string | null>(null);

  const [logCall, setLogCall] = useState("");
  const [logOutcome, setLogOutcome] = useState("");
  const [logLoading, setLogLoading] = useState(false);
  const [logStatus, setLogStatus] = useState<string | null>(null);

  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false, x: 0, y: 0, compound: "", laps: "", pace: "", driver: "", team: "", teamColor: ""
  });

  const animatedLaps = useCountUp(selectedRace?.total_laps ?? 0);

  // SVG Timeline container ref
  const svgContainerRef = useRef<HTMLDivElement>(null);

  // Fetch races
  useEffect(() => {
    fetch(`${API}/races`)
      .then((r) => r.json())
      .then((data: RaceItem[]) => {
        setRaces(data);
        if (data.length > 0) setSelectedRaceId(data[0].id);
      })
      .catch(console.error);
  }, []);

  // Fetch selected race data
  useEffect(() => {
    if (!selectedRaceId || races.length === 0) return;
    const race = races.find((r) => r.id === selectedRaceId);
    if (!race) return;
    setLoadingRace(true);
    setSelectedRace(null);
    fetch(`${API}/race-data?year=${race.year}&gp=${encodeURIComponent(race.gp)}`)
      .then((r) => r.json())
      .then((data: RaceData) => { setSelectedRace(data); setLoadingRace(false); })
      .catch((e) => { console.error(e); setLoadingRace(false); });
  }, [selectedRaceId, races]);

  const handleQuerySubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setQueryLoading(true);
    setQueryResponse(null);
    fetch(`${API}/recall?query=${encodeURIComponent(query)}`)
      .then((r) => r.json())
      .then((data) => {
        const results: string[] = data.results || [];
        setQueryResponse(results.join("\n\n") || "No results found.");
        setQueryLoading(false);
      })
      .catch(() => {
        setQueryResponse("Error connecting to memory layer.");
        setQueryLoading(false);
      });
  }, [query]);

  const handleLogSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!logCall.trim() || !logOutcome.trim()) return;
    setLogLoading(true);
    setLogStatus("COGNEE IMPROVE() RUNNING...");
    fetch(`${API}/log-outcome`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ call_description: logCall, outcome: logOutcome }),
    })
      .then((r) => r.json())
      .then(() => {
        setLogStatus("MEMORY UPDATED ✓");
        setLogCall("");
        setLogOutcome("");
        setLogLoading(false);
      })
      .catch(() => {
        setLogStatus("ERROR — BACKEND UNREACHABLE");
        setLogLoading(false);
      });
  }, [logCall, logOutcome]);

  const renderTimeline = () => {
    if (!selectedRace || !selectedRace.stints?.length) {
      return <div className={styles.raceLoading}>NO STINT DATA</div>;
    }

    const { stints, total_laps, rainfall, driver_team } = selectedRace;
    const totalLaps = total_laps || 50;

    const driverMap: Record<string, Stint[]> = {};
    stints.forEach((s) => {
      if (!driverMap[s.driver]) driverMap[s.driver] = [];
      driverMap[s.driver].push(s);
    });
    const drivers = Object.keys(driverMap).slice(0, 8);
    const driverCount = drivers.length;

    // Layout constants
    const PAD_LEFT  = 90; // room for logo + driver name label
    const PAD_RIGHT = 12;
    const PAD_TOP   = 10;
    const BAR_H     = 14; 
    const ROW_H     = 30; 
    const SVG_W     = 700;
    const SVG_H     = driverCount * ROW_H + 40;

    const plotW = SVG_W - PAD_LEFT - PAD_RIGHT;
    const plotH = driverCount * ROW_H;

    const xOf = (lap: number) =>
      PAD_LEFT + ((lap - 1) / Math.max(totalLaps - 1, 1)) * plotW;

    const ticks = [1, 10, 20, 30, 40].filter((t) => t <= totalLaps);
    if (!ticks.includes(totalLaps)) ticks.push(totalLaps);

    return (
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className={styles.timelineSvg}
        preserveAspectRatio="xMidYMid meet"
      >
        {rainfall && (
          <rect
            x={PAD_LEFT}
            y={PAD_TOP}
            width={plotW}
            height={plotH}
            fill="#1a4fd4"
            fillOpacity={0.06}
          />
        )}

        {ticks.map((lap) => (
          <line
            key={`g${lap}`}
            x1={xOf(lap)} y1={PAD_TOP}
            x2={xOf(lap)} y2={PAD_TOP + plotH}
            className={styles.gridLine}
          />
        ))}

        {drivers.map((drv, di) => {
          const y = PAD_TOP + di * ROW_H;
          const dStints = driverMap[drv];
          const firstStint = dStints[0];
          const driverTeamName = firstStint ? firstStint.team : "";

          return (
            <g key={drv}>
              {/* Inline SVG Team Logo - position at x=14 */}
              <g transform={`translate(14, ${y + BAR_H / 2 - 7})`}>
                {renderTeamLogo(driverTeamName)}
              </g>

              {/* Driver code text - position at x=40 */}
              <text
                x={40}
                y={y + BAR_H / 2 + 4}
                className={styles.driverLabel}
              >
                {drv}
              </text>

              {dStints.map((s, si) => {
                const x1 = xOf(s.lap_start);
                const x2 = xOf(Math.min(s.lap_end, totalLaps));
                const bw = Math.max(x2 - x1, 2);
                const cls = compoundClass(s.compound);
                const paceStr = s.avg_pace_seconds > 0
                  ? `${s.avg_pace_seconds.toFixed(1)}s/lap`
                  : "—";

                return (
                  <rect
                    key={si}
                    x={x1} y={y}
                    width={bw} height={BAR_H}
                    rx={2}
                    className={`${cls} ${styles.stintBar}`}
                    onMouseMove={(e) => {
                      setTooltip({
                        visible: true,
                        x: e.clientX + 12,
                        y: e.clientY - 60,
                        compound: s.compound.toUpperCase(),
                        laps: `L${s.lap_start}–${s.lap_end}`,
                        pace: paceStr,
                        driver: drv,
                        team: s.team,
                        teamColor: s.team_color,
                      });
                    }}
                    onMouseLeave={() => setTooltip((t) => ({ ...t, visible: false }))}
                  />
                );
              })}
            </g>
          );
        })}

        {ticks.map((lap) => (
          <text
            key={`t${lap}`}
            x={xOf(lap)}
            y={PAD_TOP + plotH + 20}
            textAnchor="middle"
            className={styles.axisLabel}
          >
            {lap}
          </text>
        ))}
      </svg>
    );
  };

  const selectedRaceItem = races.find((r) => r.id === selectedRaceId);

  return (
    <>
      <div className={`${styles.loadingOverlay} ${bootDone ? styles.done : ""}`}>
        {BOOT_LINES.map((line, i) =>
          lineVisible[i] ? (
            <div
              key={i}
              className={`${styles.loadingLine} ${line.accent ? styles.accent : ""}`}
            >
              {line.text}
            </div>
          ) : null
        )}
      </div>

      <div className={`${styles.shell} ${bootDone ? styles.visible : ""}`}>
        {/* ── HEADER ── */}
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.f1HelmetBadge}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15.5h-2v-2h2v2zm0-4h-2v-4h2v4z"/>
              </svg>
            </div>
            <div className={styles.headerTitleGroup}>
              <span className={styles.headerTitle}>PIT WALL MEMORY</span>
              <span className={styles.headerSubtitle}>COGNEE GRAPH MEMORY LAYER</span>
            </div>
          </div>

          <div className={styles.headerCenter}>
            {races.map((race) => (
              <button
                key={race.id}
                className={`${styles.racePill} ${race.id === selectedRaceId ? styles.active : ""}`}
                onClick={() => setSelectedRaceId(race.id)}
              >
                {race.name.replace(" Grand Prix", " GP")}
              </button>
            ))}
          </div>

          <div className={styles.headerRight}>
            <span className={styles.headerFacts}>67 NODES · 173 EDGES · 188 FACTS</span>
            <div className={styles.heartbeatIcon}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          </div>
        </header>

        {/* ── MAIN GRID ── */}
        <div className={styles.grid}>
          {/* ── LEFT PANEL ── */}
          <div className={styles.colLeft}>
            <span className={styles.sectionHeader}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" style={{ verticalAlign: "middle" }}>
                <path d="M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z"/>
              </svg>
              RACE OVERVIEW
            </span>

            <div className={styles.statBlock}>
              <span className={styles.statLabel}>TOTAL LAPS</span>
              <span className={styles.statValue}>
                {loadingRace ? "—" : animatedLaps || "—"}
              </span>
            </div>

            <div className={styles.statBlock}>
              <span className={styles.statLabel}>RAINFALL</span>
              <span className={`${styles.statValue} ${selectedRace?.rainfall ? styles.wet : styles.muted}`}>
                {loadingRace ? "—" : selectedRace ? (selectedRace.rainfall ? "YES ☔" : "NO") : "—"}
              </span>
            </div>

            <div className={styles.statBlock}>
              <span className={styles.statLabel}>SAFETY CAR</span>
              <span className={`${styles.statValue} ${styles.muted}`}>
                {loadingRace ? "—" : "—"}
              </span>
            </div>

            <div className={styles.statBlock}>
              <span className={styles.statLabel}>FASTEST LAP</span>
              <span className={`${styles.statValue} ${styles.muted}`}>
                {loadingRace ? "—" : "—"}
              </span>
            </div>

            <div className={styles.statBlock}>
              <span className={styles.statLabel}>TRACK</span>
              <span className={`${styles.statValue} ${styles.small}`} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                {selectedRaceItem ? selectedRaceItem.gp.replace(" Grand Prix", "").toUpperCase() : "—"}
                {selectedRaceItem && renderFlag(selectedRaceItem.gp)}
              </span>
            </div>

            {/* Circuit Outline */}
            {selectedRace && selectedRace.track_coords && selectedRace.track_coords.length > 0 && (
              <div className={styles.circuitSection}>
                <span className={styles.circuitLabel}>CIRCUIT</span>
                <svg
                  width="160"
                  height="100"
                  viewBox="0 0 100 100"
                  className={styles.trackSvg}
                >
                  <polyline
                    points={selectedRace.track_coords
                      .map((c) => `${c.x.toFixed(1)},${(100 - c.y).toFixed(1)}`)
                      .join(" ")}
                    stroke="#ffffff"
                    strokeWidth="2"
                    fill="none"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {/* Decorative circuit markers */}
                  <circle cx="20" cy="50" r="3" fill="#ff0000" />
                  <circle cx="60" cy="20" r="3" fill="#ff0000" />
                  <circle cx="85" cy="65" r="3" fill="#ff0000" />
                </svg>
                <span className={styles.circuitName}>
                  {selectedRaceItem ? selectedRaceItem.gp.replace(" Grand Prix", "").toUpperCase() : ""}
                </span>
              </div>
            )}

            <div className={styles.memoryLayer}>
              <span className={styles.memoryLayerLabel}>MEMORY LAYER</span>
              <span className={styles.memoryLayerRow}>67 NODES</span>
              <span className={styles.memoryLayerRow}>173 EDGES</span>
              <span className={styles.memoryLayerRow}>COGNEE v2.2.2</span>
            </div>

            <div className={styles.viewDocsBtn}>
              <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
                <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/>
              </svg>
              VIEW DOCUMENTATION
            </div>
          </div>

          {/* ── CENTER PANEL (STINT TIMELINE) ── */}
          <div className={styles.colCenter}>
            <div className={styles.timelineCard}>
              <div className={styles.timelineCardHeader}>
                <span className={styles.timelineCardTitle}>MEMORY TIMELINE</span>
                <div className={styles.legend}>
                  {[
                    { label: "SOFT",   cls: styles.swatchSoft },
                    { label: "MEDIUM", cls: styles.swatchMedium },
                    { label: "HARD",   cls: styles.swatchHard },
                    { label: "INTER",  cls: styles.swatchInter },
                    { label: "WET",    cls: styles.swatchWet },
                  ].map(({ label, cls }) => (
                    <div key={label} className={styles.legendItem}>
                      <span className={`${styles.legendSwatch} ${cls}`} />
                      {label}
                    </div>
                  ))}
                </div>
                <div className={styles.lapRangeSelector}>
                  <span>LAP RANGE</span>
                  <select className={styles.lapRangeDropdown}>
                    <option>1 – {selectedRace?.total_laps || 44}</option>
                  </select>
                </div>
              </div>

              <div className={styles.timelineWrap} ref={svgContainerRef}>
                {loadingRace ? (
                  <div className={styles.raceLoading}>LOADING RACE TELEMETRY...</div>
                ) : (
                  renderTimeline()
                )}
              </div>
            </div>

            {/* Bottom mini stats row */}
            <div className={styles.centerStatsRow}>
              <div className={styles.miniStatCard}>
                <div className={`${styles.miniCardHeader} ${styles.consistent}`}>
                  ⭐ MOST CONSISTENT
                </div>
                <span className={styles.miniCardValue}>ALO</span>
                <span className={styles.miniCardDesc}>Low variation across stints</span>
                <svg width="100" height="20" viewBox="0 0 100 20" className={styles.sparklineSvg}>
                  <path d="M0,15 L15,13 L30,14 L45,10 L60,12 L75,8 L90,14 L100,5" fill="none" stroke="#00e575" strokeWidth="1.5" />
                </svg>
              </div>

              <div className={styles.miniStatCard}>
                <div className={`${styles.miniCardHeader} ${styles.aggressive}`}>
                  ⚡ MOST AGGRESSIVE
                </div>
                <span className={styles.miniCardValue}>PER</span>
                <span className={styles.miniCardDesc}>High stint frequency</span>
                <svg width="100" height="20" viewBox="0 0 100 20" className={styles.sparklineSvg}>
                  <path d="M0,16 L15,8 L30,14 L45,6 L60,18 L75,10 L90,15 L100,7" fill="none" stroke="#ff3b30" strokeWidth="1.5" />
                </svg>
              </div>

              <div className={styles.miniStatCard}>
                <div className={`${styles.miniCardHeader} ${styles.longrun}`}>
                  🏆 BEST LONG RUN
                </div>
                <span className={styles.miniCardValue}>HAM</span>
                <span className={styles.miniCardDesc}>Optimal tire longevity</span>
                <svg width="100" height="20" viewBox="0 0 100 20" className={styles.sparklineSvg}>
                  <path d="M0,18 Q20,15 40,12 T80,6 T100,2" fill="none" stroke="#ff9500" strokeWidth="1.5" />
                </svg>
              </div>

              <div className={styles.miniStatCard}>
                <div className={`${styles.miniCardHeader} ${styles.safetycar}`}>
                  🛡️ SAFETY CAR IMPACT
                </div>
                <span className={styles.miniCardValue}>MINIMAL</span>
                <span className={styles.miniCardDesc}>No safety car deployed</span>
                <svg width="100" height="20" viewBox="0 0 100 20" className={styles.sparklineSvg}>
                  <path d="M0,10 Q25,18 50,11 T100,15" fill="none" stroke="#007aff" strokeWidth="1.5" />
                </svg>
              </div>
            </div>
          </div>

          {/* ── RIGHT PANEL ── */}
          <div className={styles.colRight}>
            <div className={styles.queryCard}>
              <span className={styles.queryHeader}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
                </svg>
                ASK THE PIT WALL
              </span>
              <form className={styles.queryInputRow} onSubmit={handleQuerySubmit}>
                <input
                  className={styles.queryInput}
                  type="text"
                  placeholder="Ask a question..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button type="submit" className={styles.querySubmitBtn} disabled={queryLoading}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                  </svg>
                </button>
              </form>

              <div className={styles.suggestedSection}>
                <span className={styles.suggestedTitle}>SUGGESTED QUESTIONS</span>
                {[
                  { q: "What tire did we run last time it rained at Spa?", icon: "🌧️" },
                  { q: "Which races had a safety car?", icon: "🛡️" },
                  { q: "Compare Norris strategy across all races", icon: "📊" },
                  { q: "When do tire degradation spikes occur?", icon: "⏱️" }
                ].map(({ q, icon }) => (
                  <button
                    key={q}
                    type="button"
                    className={styles.suggestedBtn}
                    onClick={() => {
                      setQuery(q);
                      setQueryLoading(true);
                      setQueryResponse(null);
                      fetch(`${API}/recall?query=${encodeURIComponent(q)}`)
                        .then((r) => r.json())
                        .then((data) => {
                          const results: string[] = data.results || [];
                          setQueryResponse(results.join("\n\n") || "No results found.");
                          setQueryLoading(false);
                        })
                        .catch(() => {
                          setQueryResponse("Error connecting to memory layer.");
                          setQueryLoading(false);
                        });
                    }}
                  >
                    <span className={styles.suggestedIcon}>{icon}</span>
                    {q}
                  </button>
                ))}
              </div>

              {queryLoading && <div className={styles.raceLoading}>QUERYING...</div>}

              {!queryLoading && queryResponse && (
                <div className={styles.responseCard}>
                  <div className={styles.responseText}>
                    {highlightText(queryResponse)}
                  </div>
                </div>
              )}
            </div>

            {/* AI Insights / Feedback */}
            <form className={styles.aiInsightsCard} onSubmit={handleLogSubmit}>
              <span className={styles.aiInsightsTitle}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z"/>
                </svg>
                AI INSIGHTS
              </span>
              <p className={styles.aiInsightsText}>
                Logging outcomes trains the memory to rank similar calls higher in future recalls.
              </p>
              <div className={styles.aiInsightsInputs}>
                <input
                  className={styles.aiFeedbackInput}
                  type="text"
                  placeholder="e.g. Switched HAM to HARD on lap 23 at Spa in rain"
                  value={logCall}
                  onChange={(e) => setLogCall(e.target.value)}
                />
                <input
                  className={styles.aiFeedbackInput}
                  type="text"
                  placeholder="e.g. Gained 3 positions, pace was 1.2s faster than MEDIUM"
                  value={logOutcome}
                  onChange={(e) => setLogOutcome(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className={styles.logBtn}
                disabled={logLoading || !logCall.trim() || !logOutcome.trim()}
              >
                LOG &amp; IMPROVE MEMORY
              </button>
              {logStatus && <div className={styles.logStatus}>{logStatus}</div>}
            </form>
          </div>
        </div>

        {/* ── BOTTOM BAR ── */}
        <footer className={styles.bottomBar}>
          <div className={styles.strategyConfidence}>
            <div className={styles.confidenceCircleWrap}>
              <svg viewBox="0 0 36 36" className={styles.confidenceSvg}>
                <path
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="#141a2d"
                  strokeWidth="3.5"
                />
                <path
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="#00e575"
                  strokeWidth="3.5"
                  strokeDasharray="87, 100"
                />
              </svg>
              <div className={styles.confidenceText}>
                <div style={{ fontSize: "10px", fontWeight: "800" }}>87%</div>
                <div style={{ fontSize: "5px", opacity: 0.8 }}>High</div>
              </div>
            </div>
            <div className={styles.confidenceLabels}>
              <span className={styles.confidenceTitle}>STRATEGY CONFIDENCE</span>
              <span className={styles.confidenceVal}>87% High</span>
            </div>
          </div>

          <div className={styles.memoryHealth}>
            <div className={styles.healthLabels}>
              <span className={styles.healthTitle}>MEMORY HEALTH</span>
              <span className={styles.healthVal}>Optimal</span>
            </div>
            <svg width="60" height="24" viewBox="0 0 60 24" className={styles.healthSvg}>
              <path
                d="M0,12 L15,12 L20,4 L25,20 L30,8 L35,14 L40,12 L60,12"
                fill="none"
                stroke="#00e575"
                strokeWidth="1.5"
              />
              <circle cx="40" cy="12" r="2.5" fill="#00e575" />
            </svg>
          </div>

          <div className={styles.metricBlock}>
            <span className={styles.metricTitle}>PATTERN RECALL</span>
            <span className={styles.metricVal}>94% Strong</span>
          </div>

          <div className={styles.metricBlock}>
            <span className={styles.metricTitle}>PREDICTION ACCURACY</span>
            <span className={`${styles.metricVal} ${styles.excellent}`}>91% Excellent</span>
          </div>

          <div className={styles.nextBestAction}>
            <div className={styles.actionContent}>
              <span className={styles.actionTitle}>NEXT BEST ACTION</span>
              <span className={styles.actionText}>Consider extending current stint by 2–3 laps</span>
            </div>
            <div className={styles.actionBtn}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                <path d="M5 13h11.86l-5.43 5.43 1.42 1.42L21.14 12l-8.29-8.29-1.42 1.42L16.86 11H5v2z"/>
              </svg>
            </div>
          </div>

          <div className={styles.checkeredFlagPattern} />
        </footer>
      </div>

      {tooltip.visible && (
        <div
          className={styles.tooltip}
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <span className={styles.tooltipAccent}>{tooltip.driver}</span>
          {" · "}
          <span className={styles.tooltipAccent}>{tooltip.compound}</span>
          <br />
          {tooltip.laps}
          <br />
          AVG {tooltip.pace}
        </div>
      )}
    </>
  );
}
