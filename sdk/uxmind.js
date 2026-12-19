(() => {
  const s = document.currentScript;
  if (!s) return;
  const project = s.dataset.projectId,
    api = s.dataset.apiBase;
  if (!project || !api) return;
  let sid = sessionStorage.getItem("uxmind_session");
  if (!sid) {
    sid = crypto.randomUUID ? crypto.randomUUID() : "s" + Math.random();
    sessionStorage.setItem("uxmind_session", sid);
  }
  const send = (kind, meta = {}) =>
    fetch(api + "/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        project_id: project,
        session_id: sid,
        event_type: kind,
        page_path: location.pathname,
        timestamp: Math.floor(Date.now() / 1000),
        metadata: meta,
      }),
    }).catch(() => {});
  send("pageview");
  let last = "",
    at = 0;
  document.addEventListener(
    "click",
    (e) => {
      const t = e.target.closest("button,a,[role=button]");
      if (!t) return;
      const now = Date.now(),
        sig = t.tagName + "|" + (t.id || "");
      send("click", { rage_click: sig === last && now - at < 900 ? 1 : 0 });
      last = sig;
      at = now;
    },
    { passive: true },
  );
  window.UXMind = {
    track: (name, metadata = {}) =>
      send("custom", { event_name: String(name), ...metadata }),
  };
})();
