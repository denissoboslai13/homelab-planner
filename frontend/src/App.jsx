import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, CalendarRange, Inbox, ListTodo, Plus, Sparkles } from "lucide-react";
import { api } from "./api";
import ProjectList from "./components/ProjectList";
import TimelineView from "./components/TimelineView";
import BacklogView from "./components/BacklogView";
import ProjectModal from "./components/ProjectModal";

export default function App() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("list"); // "list" | "timeline" | "backlog"
  const [statusFilter, setStatusFilter] = useState("in_progress");
  const [modalState, setModalState] = useState(null); // { mode, projectId?, highlightMilestoneId? }
  const [toast, setToast] = useState(null);
  const [testingNtfy, setTestingNtfy] = useState(false);

  const showToast = useCallback((message, tone = "info") => {
    setToast({ message, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const loadProjects = useCallback(async () => {
    try {
      const data = await api.listProjects("all");
      setProjects(data);
    } catch (err) {
      showToast(err.message || "Failed to load projects", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const counts = useMemo(() => {
    const c = { in_progress: 0, paused: 0, done: 0, backlog: 0 };
    for (const p of projects) {
      if (c[p.status] !== undefined) c[p.status] += 1;
    }
    return c;
  }, [projects]);

  const filteredListProjects = useMemo(
    () => projects.filter((p) => p.status === statusFilter),
    [projects, statusFilter]
  );

  const backlogItems = useMemo(
    () =>
      projects
        .filter((p) => p.status === "backlog")
        .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "")),
    [projects]
  );

  const activeModalProject = useMemo(() => {
    if (!modalState || modalState.mode !== "edit") return null;
    return projects.find((p) => p.id === modalState.projectId) || null;
  }, [modalState, projects]);

  const handleSaveProject = async (projectId, payload, queuedMilestones = []) => {
    if (projectId) {
      const updated = await api.updateProject(projectId, payload);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast("Project updated");
    } else {
      let created = await api.createProject(payload);
      if (queuedMilestones.length > 0) {
        for (const ms of queuedMilestones) {
          await api.createMilestone(created.id, {
            title: ms.title,
            target_date: ms.target_date,
            done: ms.done,
            remind_days: ms.remind_days,
          });
        }
        await loadProjects();
      } else {
        setProjects((prev) => [created, ...prev]);
      }
      showToast(payload.status === "backlog" ? "Added to Backlog" : "Project created");
    }
  };

  const handleDeleteProject = async (projectId) => {
    await api.deleteProject(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    showToast("Project deleted");
  };

  const handleAddMilestone = async (projectId, payload) => {
    const ms = await api.createMilestone(projectId, payload);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: [...(p.milestones || []), ms].sort((a, b) =>
                a.target_date.localeCompare(b.target_date)
              ),
            }
          : p
      )
    );
  };

  const handleUpdateMilestone = async (milestoneId, payload) => {
    const updated = await api.updateMilestone(milestoneId, payload);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === updated.project_id
          ? {
              ...p,
              milestones: (p.milestones || [])
                .map((m) => (m.id === updated.id ? updated : m))
                .sort((a, b) => a.target_date.localeCompare(b.target_date)),
            }
          : p
      )
    );
  };

  const handleDeleteMilestone = async (milestoneId) => {
    await api.deleteMilestone(milestoneId);
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        milestones: (p.milestones || []).filter((m) => m.id !== milestoneId),
      }))
    );
  };

  const handleQuickAddBacklog = async (payload) => {
    try {
      const created = await api.createProject(payload);
      setProjects((prev) => [created, ...prev]);
      showToast("Added to Backlog");
    } catch (err) {
      showToast(err.message || "Could not add thought", "error");
    }
  };

  const handlePromoteBacklog = async (projectId, payload) => {
    try {
      const updated = await api.updateProject(projectId, payload);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast("Moved to In Progress");
    } catch (err) {
      showToast(err.message || "Could not promote item", "error");
    }
  };

  const handleTestReminder = async () => {
    if (testingNtfy) return;
    setTestingNtfy(true);
    try {
      await api.sendTestReminder();
      showToast("Test ntfy notification sent");
    } catch (err) {
      showToast(err.message || "Failed to send test alert", "error");
    } finally {
      setTestingNtfy(false);
    }
  };

  const openProjectModal = (project, highlightMilestoneId = null) => {
    setModalState({ mode: "edit", projectId: project.id, highlightMilestoneId });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <span className="brand-name">Planner</span>
          </div>

          <nav className="main-nav" aria-label="Primary views">
            <button
              type="button"
              className={`nav-tab ${view === "list" ? "active" : ""}`}
              onClick={() => setView("list")}
            >
              <ListTodo size={16} />
              <span>Projects</span>
              <span className="nav-badge">{counts.in_progress}</span>
            </button>
            <button
              type="button"
              className={`nav-tab ${view === "timeline" ? "active" : ""}`}
              onClick={() => setView("timeline")}
            >
              <CalendarRange size={16} />
              <span>Timeline</span>
            </button>
            <button
              type="button"
              className={`nav-tab ${view === "backlog" ? "active" : ""}`}
              onClick={() => setView("backlog")}
            >
              <Inbox size={16} />
              <span>Backlog</span>
              <span className="nav-badge">{counts.backlog}</span>
            </button>
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-icon"
              onClick={handleTestReminder}
              disabled={testingNtfy}
              title="Send test ntfy notification"
              aria-label="Send test ntfy notification"
            >
              <Bell size={16} />
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setModalState({ mode: "quick" })}
            >
              <Sparkles size={15} />
              <span className="hide-xs">Quick Thought</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setModalState({ mode: "new" })}
            >
              <Plus size={16} />
              <span>New Project</span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-wrap">
        {loading ? (
          <div className="panel loading-panel">Loading projects...</div>
        ) : view === "list" ? (
          <ProjectList
            projects={filteredListProjects}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            counts={counts}
            onSelectProject={openProjectModal}
            onNewProject={() => setModalState({ mode: "new" })}
            onOpenBacklog={() => setView("backlog")}
          />
        ) : view === "timeline" ? (
          <TimelineView
            projects={projects}
            onSelectProject={openProjectModal}
            onNewProject={() => setModalState({ mode: "new" })}
          />
        ) : (
          <BacklogView
            items={backlogItems}
            onQuickAdd={handleQuickAddBacklog}
            onSelectProject={openProjectModal}
            onPromote={handlePromoteBacklog}
          />
        )}
      </main>

      {modalState && (
        <ProjectModal
          mode={modalState.mode}
          project={activeModalProject}
          highlightMilestoneId={modalState.highlightMilestoneId}
          onClose={() => setModalState(null)}
          onSaveProject={handleSaveProject}
          onDeleteProject={handleDeleteProject}
          onAddMilestone={handleAddMilestone}
          onUpdateMilestone={handleUpdateMilestone}
          onDeleteMilestone={handleDeleteMilestone}
        />
      )}

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">
          {toast.message}
        </div>
      )}
    </div>
  );
}
