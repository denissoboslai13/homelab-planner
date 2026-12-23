async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (res.status === 204) {
    return null;
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const detail =
      (data && (typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail))) ||
      `Request failed (${res.status})`;
    throw new Error(detail);
  }
  return data;
}

export const api = {
  listProjects(status = "all") {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return request(`/api/projects${query}`);
  },
  createProject(payload) {
    return request("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateProject(id, payload) {
    return request(`/api/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deleteProject(id) {
    return request(`/api/projects/${id}`, {
      method: "DELETE",
    });
  },
  createMilestone(projectId, payload) {
    return request(`/api/projects/${projectId}/milestones`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateMilestone(id, payload) {
    return request(`/api/milestones/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deleteMilestone(id) {
    return request(`/api/milestones/${id}`, {
      method: "DELETE",
    });
  },
  sendTestReminder() {
    return request("/api/reminders/test", {
      method: "POST",
    });
  },
};
