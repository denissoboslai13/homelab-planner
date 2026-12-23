import React, { useState } from "react";
import { ArrowRight, Inbox, Plus, X } from "lucide-react";
import { COLOR_PRESETS, formatShortDate, todayISO } from "../dateUtils";

export default function BacklogView({
  items,
  onQuickAdd,
  onSelectProject,
  onPromote,
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [promoting, setPromoting] = useState(null);
  const [startDate, setStartDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState("");
  const [color, setColor] = useState("#7B6CF0");
  const [remindDays, setRemindDays] = useState("7, 1");
  const [promotingBusy, setPromotingBusy] = useState(false);

  const handleQuickSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onQuickAdd({
        title: title.trim(),
        notes: notes.trim() || null,
        status: "backlog",
      });
      setTitle("");
      setNotes("");
      setShowNotes(false);
    } finally {
      setSubmitting(false);
    }
  };

  const openPromote = (item, e) => {
    e.stopPropagation();
    setPromoting(item);
    setStartDate(item.start_date || todayISO());
    setDueDate(item.due_date || "");
    setColor(item.color || "#7B6CF0");
    setRemindDays(item.remind_days ?? "7, 1");
  };

  const handlePromoteSubmit = async (e) => {
    e.preventDefault();
    if (!promoting || promotingBusy) return;
    setPromotingBusy(true);
    try {
      await onPromote(promoting.id, {
        status: "in_progress",
        start_date: startDate || null,
        due_date: dueDate || null,
        color,
        remind_days: remindDays.trim() || null,
      });
      setPromoting(null);
    } finally {
      setPromotingBusy(false);
    }
  };

  return (
    <section className="panel">
      <form className="quick-capture" onSubmit={handleQuickSubmit}>
        <div className="quick-capture-row">
          <input
            type="text"
            className="input quick-input"
            placeholder="Jot down a thought, idea, or future project..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${showNotes ? "active" : ""}`}
            onClick={() => setShowNotes((v) => !v)}
          >
            Notes
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!title.trim() || submitting}
          >
            <Plus size={16} /> Add
          </button>
        </div>
        {showNotes && (
          <textarea
            className="input quick-notes"
            rows={2}
            placeholder="Optional details or links..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        )}
      </form>

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Inbox size={22} />
          </div>
          <h3>Your backlog is clear</h3>
          <p>Capture undated thoughts and project ideas here whenever they strike.</p>
        </div>
      ) : (
        <div className="backlog-list">
          {items.map((item) => (
            <div
              key={item.id}
              className="backlog-row"
              onClick={() => onSelectProject(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectProject(item);
                }
              }}
            >
              <div className="backlog-row-main">
                <div className="backlog-title">{item.title}</div>
                {item.notes && <p className="backlog-notes">{item.notes}</p>}
                <span className="backlog-meta">
                  Added {formatShortDate(item.created_at?.slice(0, 10))}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-promote"
                onClick={(e) => openPromote(item, e)}
              >
                Move to In Progress <ArrowRight size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {promoting && (
        <div className="modal-backdrop" onClick={() => setPromoting(null)}>
          <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="modal-kicker">Move to In Progress</p>
                <h2>{promoting.title}</h2>
              </div>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setPromoting(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form className="modal-body" onSubmit={handlePromoteSubmit}>
              <div className="form-grid-2">
                <label className="field">
                  <span>Start date</span>
                  <input
                    type="date"
                    className="input"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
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
                    required
                  />
                </label>
              </div>

              <div className="field">
                <span>Timeline color</span>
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
                </div>
              </div>

              <label className="field">
                <span>ntfy reminders (days before due, optional)</span>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. 7, 1"
                  value={remindDays}
                  onChange={(e) => setRemindDays(e.target.value)}
                />
              </label>

              <div className="modal-foot">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setPromoting(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={promotingBusy}
                >
                  {promotingBusy ? "Moving..." : "Start Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
