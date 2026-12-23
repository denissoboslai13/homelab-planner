import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarRange, Plus } from "lucide-react";
import { addDays, diffDays, formatShortDate, parseISODate } from "../dateUtils";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function getWindow(zoom, offset) {
  const today = startOfDay(new Date());

  if (zoom === "month") {
    // 35-day window centered gently around today + offset * 28 days
    const anchor = addDays(today, offset * 28);
    const start = addDays(anchor, -7);
    const end = addDays(start, 35);
    return { start, end, totalDays: 35 };
  }

  if (zoom === "quarter") {
    // 3 calendar months starting from current month + offset * 3
    const baseMonth = today.getMonth() + offset * 3;
    const start = new Date(today.getFullYear(), baseMonth, 1);
    const end = new Date(today.getFullYear(), baseMonth + 3, 1);
    return { start, end, totalDays: diffDays(end, start) };
  }

  // Year: 12 calendar months starting from Jan of current year + offset
  const year = today.getFullYear() + offset;
  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);
  return { start, end, totalDays: diffDays(end, start) };
}

function buildTicks(start, end, totalDays, zoom) {
  const months = [];
  let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cursor < end) {
    const nextMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    const segStart = cursor < start ? start : cursor;
    const segEnd = nextMonth > end ? end : nextMonth;
    const leftPct = (diffDays(segStart, start) / totalDays) * 100;
    const widthPct = (diffDays(segEnd, segStart) / totalDays) * 100;
    const showYear = cursor.getMonth() === 0 || months.length === 0;
    months.push({
      key: `${cursor.getFullYear()}-${cursor.getMonth()}`,
      label: showYear
        ? `${MONTH_NAMES[cursor.getMonth()]} ${cursor.getFullYear()}`
        : MONTH_NAMES[cursor.getMonth()],
      leftPct,
      widthPct,
    });
    cursor = nextMonth;
  }

  const gridLines = [];
  if (zoom === "month") {
    // Every 2 days or Mondays
    for (let i = 0; i < totalDays; i++) {
      const d = addDays(start, i);
      const isMonday = d.getDay() === 1;
      const isFirst = d.getDate() === 1;
      if (isMonday || isFirst || i % 3 === 0) {
        gridLines.push({
          key: `d-${i}`,
          leftPct: (i / totalDays) * 100,
          label: String(d.getDate()),
          strong: isFirst || isMonday,
        });
      }
    }
  } else if (zoom === "quarter") {
    // Every Monday + 1st of month
    for (let i = 0; i < totalDays; i++) {
      const d = addDays(start, i);
      if (d.getDate() === 1 || d.getDay() === 1) {
        gridLines.push({
          key: `q-${i}`,
          leftPct: (i / totalDays) * 100,
          label: d.getDate() === 1 ? "" : String(d.getDate()),
          strong: d.getDate() === 1,
        });
      }
    }
  } else {
    // Monthly lines for year view
    months.forEach((m) => {
      gridLines.push({
        key: `y-${m.key}`,
        leftPct: m.leftPct,
        label: "",
        strong: true,
      });
    });
  }

  return { months, gridLines };
}

export default function TimelineView({
  projects,
  onSelectProject,
  onNewProject,
}) {
  const [zoom, setZoom] = useState("quarter");
  const [offset, setOffset] = useState(0);
  const [includePaused, setIncludePaused] = useState(false);

  const visibleProjects = useMemo(() => {
    return projects.filter((p) => {
      if (p.status === "in_progress") return true;
      if (includePaused && p.status === "paused") return true;
      return false;
    });
  }, [projects, includePaused]);

  const scheduled = useMemo(
    () => visibleProjects.filter((p) => p.start_date || p.due_date),
    [visibleProjects]
  );
  const unscheduled = useMemo(
    () => visibleProjects.filter((p) => !p.start_date && !p.due_date),
    [visibleProjects]
  );

  const { start, end, totalDays } = useMemo(() => getWindow(zoom, offset), [zoom, offset]);
  const { months, gridLines } = useMemo(
    () => buildTicks(start, end, totalDays, zoom),
    [start, end, totalDays, zoom]
  );

  const today = startOfDay(new Date());
  const todayOffset = diffDays(today, start);
  const todayPct = todayOffset >= 0 && todayOffset <= totalDays ? (todayOffset / totalDays) * 100 : null;

  const rangeLabel = useMemo(() => {
    const endInclusive = addDays(end, -1);
    const fmt = (d) =>
      d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    return `${fmt(start)} – ${fmt(endInclusive)}`;
  }, [start, end]);

  const handleZoomChange = (nextZoom) => {
    setZoom(nextZoom);
    setOffset(0);
  };

  return (
    <section className="panel">
      <div className="panel-head timeline-head">
        <div className="timeline-nav">
          <div className="btn-group">
            <button
              type="button"
              className="btn btn-icon"
              onClick={() => setOffset((o) => o - 1)}
              aria-label="Previous range"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setOffset(0)}
            >
              Today
            </button>
            <button
              type="button"
              className="btn btn-icon"
              onClick={() => setOffset((o) => o + 1)}
              aria-label="Next range"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <span className="timeline-range">{rangeLabel}</span>
        </div>

        <div className="timeline-controls">
          <label className="inline-check">
            <input
              type="checkbox"
              checked={includePaused}
              onChange={(e) => setIncludePaused(e.target.checked)}
            />
            <span>Paused</span>
          </label>

          <div className="pill-group" role="tablist" aria-label="Timeline zoom">
            {[
              { key: "month", label: "Month" },
              { key: "quarter", label: "Quarter" },
              { key: "year", label: "Year" },
            ].map((z) => (
              <button
                key={z.key}
                type="button"
                role="tab"
                aria-selected={zoom === z.key}
                className={`pill ${zoom === z.key ? "active" : ""}`}
                onClick={() => handleZoomChange(z.key)}
              >
                {z.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {scheduled.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <CalendarRange size={22} />
          </div>
          <h3>Nothing on the timeline yet</h3>
          <p>Add start and due dates to your active projects to visualize them here.</p>
          <button type="button" className="btn btn-primary" onClick={onNewProject}>
            <Plus size={16} /> New Project
          </button>
        </div>
      ) : (
        <div className="timeline-scroll">
          <div className="timeline-grid">
            {/* Header row */}
            <div className="timeline-row timeline-header-row">
              <div className="timeline-label-col timeline-header-label">Project</div>
              <div className="timeline-track-col">
                <div className="timeline-months">
                  {months.map((m) => (
                    <div
                      key={m.key}
                      className="timeline-month-cell"
                      style={{ left: `${m.leftPct}%`, width: `${m.widthPct}%` }}
                    >
                      {m.label}
                    </div>
                  ))}
                </div>
                {zoom !== "year" && (
                  <div className="timeline-days">
                    {gridLines
                      .filter((g) => g.label)
                      .map((g) => (
                        <span
                          key={g.key}
                          className="timeline-day-tick"
                          style={{ left: `${g.leftPct}%` }}
                        >
                          {g.label}
                        </span>
                      ))}
                  </div>
                )}
                {todayPct !== null && (
                  <div className="today-pill" style={{ left: `${todayPct}%` }}>
                    Today
                  </div>
                )}
              </div>
            </div>

            {/* Project rows */}
            {scheduled.map((project) => {
              const rawStart = parseISODate(project.start_date) || parseISODate(project.due_date);
              const rawEnd = parseISODate(project.due_date) || rawStart;
              const barStart = rawStart <= rawEnd ? rawStart : rawEnd;
              const barEndExclusive = addDays(rawEnd >= rawStart ? rawEnd : rawStart, 1);

              const startOffset = diffDays(barStart, start);
              const endOffset = diffDays(barEndExclusive, start);

              const inView = endOffset > 0 && startOffset < totalDays;
              const clampedStart = Math.max(0, startOffset);
              const clampedEnd = Math.min(totalDays, endOffset);
              const leftPct = (clampedStart / totalDays) * 100;
              const widthPct = Math.max(1.2, ((clampedEnd - clampedStart) / totalDays) * 100);
              const clippedLeft = startOffset < 0;
              const clippedRight = endOffset > totalDays;

              const color = project.color || "#7B6CF0";

              return (
                <div key={project.id} className="timeline-row">
                  <button
                    type="button"
                    className="timeline-label-col timeline-project-btn"
                    onClick={() => onSelectProject(project)}
                  >
                    <span className="color-dot" style={{ backgroundColor: color }} />
                    <span className="timeline-project-name">{project.title}</span>
                  </button>

                  <div className="timeline-track-col timeline-track">
                    {gridLines.map((g) => (
                      <div
                        key={g.key}
                        className={`timeline-gridline ${g.strong ? "strong" : ""}`}
                        style={{ left: `${g.leftPct}%` }}
                      />
                    ))}

                    {todayPct !== null && (
                      <div className="today-line" style={{ left: `${todayPct}%` }} />
                    )}

                    {inView && (
                      <button
                        type="button"
                        className={`timeline-bar ${clippedLeft ? "clip-left" : ""} ${clippedRight ? "clip-right" : ""} ${project.status === "paused" ? "is-paused" : ""}`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          "--bar-color": color,
                        }}
                        onClick={() => onSelectProject(project)}
                        title={`${project.title}: ${formatShortDate(project.start_date) || "?"} → ${formatShortDate(project.due_date) || "?"}`}
                      >
                        <span className="timeline-bar-text">{project.title}</span>
                      </button>
                    )}

                    {(project.milestones || []).map((ms) => {
                      const msDate = parseISODate(ms.target_date);
                      if (!msDate) return null;
                      const msOffset = diffDays(msDate, start) + 0.5;
                      if (msOffset < 0 || msOffset > totalDays) return null;
                      const msPct = (msOffset / totalDays) * 100;
                      return (
                        <button
                          key={ms.id}
                          type="button"
                          className={`timeline-milestone ${ms.done ? "is-done" : ""}`}
                          style={{
                            left: `${msPct}%`,
                            "--bar-color": color,
                          }}
                          title={`${ms.title} — ${formatShortDate(ms.target_date)}${ms.done ? " (Done)" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectProject(project, ms.id);
                          }}
                          aria-label={`Milestone ${ms.title} on ${ms.target_date}`}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {unscheduled.length > 0 && (
        <div className="unscheduled-bar">
          <span className="unscheduled-label">Unscheduled active projects:</span>
          <div className="unscheduled-chips">
            {unscheduled.map((p) => (
              <button
                key={p.id}
                type="button"
                className="unscheduled-chip"
                onClick={() => onSelectProject(p)}
              >
                <span className="color-dot sm" style={{ backgroundColor: p.color || "#7B6CF0" }} />
                {p.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
