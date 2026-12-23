import React from "react";
import { Bell, Calendar, CheckCircle2, PauseCircle, Plus, Sparkles } from "lucide-react";
import { formatRelativeDue, formatShortDate } from "../dateUtils";

export default function ProjectList({
  projects,
  statusFilter,
  onStatusFilterChange,
  counts,
  onSelectProject,
  onNewProject,
  onOpenBacklog,
}) {
  const filters = [
    { key: "in_progress", label: "In Progress", count: counts.in_progress },
    { key: "paused", label: "Paused", count: counts.paused },
    { key: "done", label: "Completed", count: counts.done },
  ];

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="pill-group" role="tablist" aria-label="Project status filter">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={statusFilter === f.key}
              className={`pill ${statusFilter === f.key ? "active" : ""}`}
              onClick={() => onStatusFilterChange(f.key)}
            >
              <span>{f.label}</span>
              <span className="pill-count">{f.count}</span>
            </button>
          ))}
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            {statusFilter === "in_progress" ? (
              <Sparkles size={22} />
            ) : statusFilter === "paused" ? (
              <PauseCircle size={22} />
            ) : (
              <CheckCircle2 size={22} />
            )}
          </div>
          <h3>
            {statusFilter === "in_progress"
              ? "No active projects yet"
              : statusFilter === "paused"
                ? "No paused projects"
                : "No completed projects yet"}
          </h3>
          <p>
            {statusFilter === "in_progress"
              ? "Start a new project or promote an idea from your Backlog."
              : "Projects you mark as " + statusFilter + " will show up here."}
          </p>
          {statusFilter === "in_progress" && (
            <div className="empty-actions">
              <button type="button" className="btn btn-primary" onClick={onNewProject}>
                <Plus size={16} /> New Project
              </button>
              {counts.backlog > 0 && (
                <button type="button" className="btn btn-ghost" onClick={onOpenBacklog}>
                  Browse Backlog ({counts.backlog})
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="project-list">
          {projects.map((project) => {
            const totalMs = project.milestones?.length || 0;
            const doneMs = project.milestones?.filter((m) => m.done).length || 0;
            const dueInfo =
              project.status === "done"
                ? { text: "Completed", tone: "done" }
                : formatRelativeDue(project.due_date);

            return (
              <button
                key={project.id}
                type="button"
                className={`project-row ${dueInfo.tone === "overdue" ? "is-overdue" : ""}`}
                onClick={() => onSelectProject(project)}
              >
                <div className="project-row-left">
                  <span
                    className="color-dot"
                    style={{ backgroundColor: project.color || "#7B6CF0" }}
                    aria-hidden="true"
                  />
                  <div className="project-row-text">
                    <div className="project-row-title-line">
                      <span className="project-title">{project.title}</span>
                      {project.remind_days && project.status === "in_progress" && (
                        <span
                          className="reminder-chip"
                          title={`Reminders: ${project.remind_days}d before due`}
                        >
                          <Bell size={12} />
                        </span>
                      )}
                    </div>
                    {project.notes && (
                      <p className="project-notes-preview">{project.notes}</p>
                    )}
                  </div>
                </div>

                <div className="project-row-right">
                  {totalMs > 0 && (
                    <div
                      className="milestone-badge"
                      title={`${doneMs} of ${totalMs} milestones completed`}
                    >
                      <span className="milestone-count">
                        {doneMs}/{totalMs}
                      </span>
                      <span className="milestone-mini-track">
                        <span
                          className="milestone-mini-fill"
                          style={{
                            width: `${Math.round((doneMs / totalMs) * 100)}%`,
                            backgroundColor: project.color || "#7B6CF0",
                          }}
                        />
                      </span>
                    </div>
                  )}

                  <div className="due-cell">
                    {project.due_date ? (
                      <>
                        <span className="due-date">
                          <Calendar size={13} />
                          {formatShortDate(project.due_date)}
                        </span>
                        <span className={`due-badge tone-${dueInfo.tone}`}>
                          {dueInfo.text}
                        </span>
                      </>
                    ) : (
                      <span className="due-badge tone-muted">No due date</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
