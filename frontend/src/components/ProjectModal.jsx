import React, { useEffect, useState } from "react";
import { Bell, Check, Plus, Trash2, X } from "lucide-react";
import { COLOR_PRESETS, formatShortDate, todayISO } from "../dateUtils";

export default function ProjectModal({
  mode, // "edit" | "new" | "quick"
  project,
  highlightMilestoneId,
  onClose,
  onSaveProject,
  onDeleteProject,
  onAddMilestone,
  onUpdateMilestone,
  onDeleteMilestone,
}) {
  const isEdit = mode === "edit" && project;
  const isQuick = mode === "quick";

  const [title, setTitle] = useState(isEdit ? project.title : "");
  const [status, setStatus] = useState(
    isEdit ? project.status : isQuick ? "backlog" : "in_progress"
  );
  const [color, setColor] = useState(isEdit ? project.color || "#7B6CF0" : "#7B6CF0");
  const [startDate, setStartDate] = useState(
    isEdit ? project.start_date || "" : isQuick ? "" : todayISO()
  );
  const [dueDate, setDueDate] = useState(isEdit ? project.due_date || "" : "");
  const [remindDays, setRemindDays] = useState(
    isEdit ? project.remind_days || "" : isQuick ? "" : "7, 1"
  );
  const [notes, setNotes] = useState(isEdit ? project.notes || "" : "");

  // Milestones state (for existing project or queued for new project)
  const [queuedMilestones, setQueuedMilestones] = useState([]);
  const [msTitle, setMsTitle] = useState("");
  const [msDate, setMsDate] = useState("");
  const [msRemind, setMsRemind] = useState("");
  const [showMsForm, setShowMsForm] = useState(false);

  const [editingMsId, setEditingMsId] = useState(null);
  const [editMsTitle, setEditMsTitle] = useState("");
  const [editMsDate, setEditMsDate] = useState("");
  const [editMsRemind, setEditMsRemind] = useState("");

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const milestones = isEdit ? project.milestones || [] : queuedMilestones;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setError("");
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        notes: notes.trim() || null,
        status,
        color,
        start_date: startDate || null,
        due_date: dueDate || null,
        remind_days: remindDays.trim() || null,
      };
      await onSaveProject(isEdit ? project.id : null, payload, queuedMilestones);
      onClose();
    } catch (err) {
      setError(err.message || "Could not save project");
    } finally {
      setSaving(false);
    }
  };

  const handleAddMs = async (e) => {
    e.preventDefault();
    if (!msTitle.trim() || !msDate) return;
    setError("");
    const payload = {
      title: msTitle.trim(),
      target_date: msDate,
      done: false,
      remind_days: msRemind.trim() || null,
    };

    if (isEdit) {
      try {
        await onAddMilestone(project.id, payload);
        setMsTitle("");
        setMsDate("");
        setMsRemind("");
        setShowMsForm(false);
      } catch (err) {
        setError(err.message || "Could not add milestone");
      }
    } else {
      setQueuedMilestones((prev) => [
        ...prev,
        { ...payload, id: `tmp-${Date.now()}` },
      ]);
      setMsTitle("");
      setMsDate("");
      setMsRemind("");
      setShowMsForm(false);
    }
  };

  const startEditMs = (ms) => {
    setEditingMsId(ms.id);
    setEditMsTitle(ms.title);
    setEditMsDate(ms.target_date);
    setEditMsRemind(ms.remind_days || "");
  };

  const saveEditMs = async (ms) => {
    if (!editMsTitle.trim() || !editMsDate) return;
    setError("");
    if (isEdit) {
      try {
        await onUpdateMilestone(ms.id, {
          title: editMsTitle.trim(),
          target_date: editMsDate,
          remind_days: editMsRemind.trim() || null,
        });
        setEditingMsId(null);
      } catch (err) {
        setError(err.message || "Could not update milestone");
      }
    } else {
      setQueuedMilestones((prev) =>
        prev.map((item) =>
          item.id === ms.id
            ? {
                ...item,
                title: editMsTitle.trim(),
                target_date: editMsDate,
                remind_days: editMsRemind.trim() || null,
              }
            : item
        )
      );
      setEditingMsId(null);
    }
  };

  const toggleMsDone = async (ms) => {
    if (isEdit) {
      await onUpdateMilestone(ms.id, { done: !ms.done });
    } else {
      setQueuedMilestones((prev) =>
        prev.map((item) => (item.id === ms.id ? { ...item, done: !item.done } : item))
      );
    }
  };

  const removeMs = async (ms) => {
    if (isEdit) {
      await onDeleteMilestone(ms.id);
    } else {
      setQueuedMilestones((prev) => prev.filter((item) => item.id !== ms.id));
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      await onDeleteProject(project.id);
      onClose();
    } catch (err) {
      setError(err.message || "Could not delete project");
      setSaving(false);
    }
  };

  const showScheduling = status !== "backlog";

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <p className="modal-kicker">
              {isEdit ? "Edit Project" : isQuick ? "Quick Thought" : "New Project"}
            </p>
            <h2>{isEdit ? project.title : isQuick ? "Capture to Backlog" : "Create Project"}</h2>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="modal-body" onSubmit={handleSubmit}>
          {error && <div className="form-error">{error}</div>}

          <label className="field">
            <span>Title</span>
            <input
              type="text"
              className="input"
              placeholder={isQuick ? "e.g. Build a local recipe book" : "e.g. Thesis literature review"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              required
              maxLength={200}
            />
          </label>

          <div className="form-grid-2">
            <label className="field">
              <span>Status</span>
              <select
                className="input"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="in_progress">In Progress</option>
                <option value="backlog">Backlog</option>
                <option value="paused">Paused</option>
                <option value="done">Completed</option>
              </select>
            </label>

            <div className="field">
              <span>Color</span>
              <div className="swatch-row">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    className={`swatch ${color.toLowerCase() === c.hex.toLowerCase() ? "selected" : ""}`}
                    style={{ backgroundColor: c.hex }}
                    onClick={() => setColor(c.hex)}
                    title={c.name}
                  />
                ))}
                <label className="swatch-custom" title="Custom color">
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  />
                </label>
              </div>
            </div>
          </div>

          {showScheduling && (
            <>
              <div className="form-grid-2">
                <label className="field">
                  <span>Start date</span>
                  <input
                    type="date"
                    className="input"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Due date</span>
                  <input
                    type="date"
                    className="input"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    min={startDate || undefined}
                  />
                </label>
              </div>

              <div className="field">
                <div className="field-label-row">
                  <span>ntfy reminders (days before due)</span>
                  <div className="chip-presets">
                    {["7, 1", "14, 7, 1", "3, 1, 0"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="mini-chip"
                        onClick={() => setRemindDays(preset)}
                      >
                        {preset}
                      </button>
                    ))}
                    {remindDays && (
                      <button
                        type="button"
                        className="mini-chip"
                        onClick={() => setRemindDays("")}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  className="input"
                  placeholder="Leave blank for none, or e.g. 7, 1"
                  value={remindDays}
                  onChange={(e) => setRemindDays(e.target.value)}
                />
              </div>
            </>
          )}

          <label className="field">
            <span>Notes</span>
            <textarea
              className="input"
              rows={3}
              placeholder="Optional notes, links, or next steps..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          {/* Optional Milestones Section */}
          {showScheduling && (
            <div className="milestones-section">
              <div className="milestones-head">
                <span className="milestones-title">
                  Milestones <span className="muted">(optional)</span>
                </span>
                {!showMsForm && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setShowMsForm(true);
                      if (!msDate) setMsDate(dueDate || todayISO());
                    }}
                  >
                    <Plus size={14} /> Add milestone
                  </button>
                )}
              </div>

              {milestones.length > 0 && (
                <div className="milestone-list">
                  {milestones.map((ms) => {
                    const isEditingThis = editingMsId === ms.id;
                    const isHighlighted = highlightMilestoneId === ms.id;

                    if (isEditingThis) {
                      return (
                        <div key={ms.id} className="ms-edit-row">
                          <input
                            type="text"
                            className="input input-sm"
                            value={editMsTitle}
                            onChange={(e) => setEditMsTitle(e.target.value)}
                            placeholder="Milestone title"
                          />
                          <div className="ms-edit-sub">
                            <input
                              type="date"
                              className="input input-sm"
                              value={editMsDate}
                              onChange={(e) => setEditMsDate(e.target.value)}
                            />
                            <input
                              type="text"
                              className="input input-sm"
                              value={editMsRemind}
                              onChange={(e) => setEditMsRemind(e.target.value)}
                              placeholder="Remind (e.g. 3, 1)"
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => saveEditMs(ms)}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setEditingMsId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={ms.id}
                        className={`ms-item ${ms.done ? "is-done" : ""} ${isHighlighted ? "is-highlighted" : ""}`}
                      >
                        <button
                          type="button"
                          className={`ms-check ${ms.done ? "checked" : ""}`}
                          onClick={() => toggleMsDone(ms)}
                          aria-label={ms.done ? "Mark incomplete" : "Mark complete"}
                        >
                          {ms.done && <Check size={12} />}
                        </button>
                        <div
                          className="ms-info"
                          onClick={() => startEditMs(ms)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") startEditMs(ms);
                          }}
                        >
                          <span className="ms-title">{ms.title}</span>
                          <span className="ms-meta">
                            {formatShortDate(ms.target_date)}
                            {ms.remind_days && (
                              <span className="ms-remind">
                                <Bell size={11} /> {ms.remind_days}d
                              </span>
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-icon btn-danger-subtle"
                          onClick={() => removeMs(ms)}
                          aria-label="Delete milestone"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {showMsForm && (
                <div className="ms-add-box">
                  <input
                    type="text"
                    className="input input-sm"
                    placeholder="Milestone title"
                    value={msTitle}
                    onChange={(e) => setMsTitle(e.target.value)}
                    autoFocus
                  />
                  <div className="ms-edit-sub">
                    <input
                      type="date"
                      className="input input-sm"
                      value={msDate}
                      onChange={(e) => setMsDate(e.target.value)}
                    />
                    <input
                      type="text"
                      className="input input-sm"
                      placeholder="Remind days (e.g. 3, 1)"
                      value={msRemind}
                      onChange={(e) => setMsRemind(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handleAddMs}
                      disabled={!msTitle.trim() || !msDate}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setShowMsForm(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="modal-foot">
            <div>
              {isEdit && (
                <button
                  type="button"
                  className={`btn ${confirmDelete ? "btn-danger" : "btn-ghost btn-danger-text"}`}
                  onClick={handleDelete}
                  disabled={saving}
                >
                  <Trash2 size={15} />
                  {confirmDelete ? "Click again to delete" : "Delete"}
                </button>
              )}
            </div>
            <div className="modal-foot-right">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving || !title.trim()}>
                {saving ? "Saving..." : isEdit ? "Save Changes" : isQuick ? "Add to Backlog" : "Create Project"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
