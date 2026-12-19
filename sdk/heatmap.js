(function () {
  "use strict";

  const API = "http://127.0.0.1:8000/api/heatmaps/click";
  const SESSION_KEY = "uxmind_session_id";

  function createSessionId() {
    return (
      "uxm_" +
      (window.crypto && crypto.randomUUID
        ? crypto.randomUUID()
        : Date.now() + "_" + Math.random().toString(36).slice(2))
    );
  }

  function getSessionId() {
    let id = sessionStorage.getItem(SESSION_KEY);

    if (!id) {
      id = createSessionId();
      sessionStorage.setItem(SESSION_KEY, id);
    }

    return id;
  }

  function safeElementName(element) {
    if (!element) return null;

    const tag = element.tagName ? element.tagName.toLowerCase() : null;

    // Never capture form values or editable content.
    if (
      element.closest &&
      element.closest("input, textarea, select, [contenteditable='true']")
    ) {
      return {
        tag: "form-control",
        text: "[redacted]",
      };
    }

    const text = (element.innerText || element.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);

    return {
      tag,
      text: text || null,
    };
  }

  function trackClick(event) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    if (!width || !height) return;

    const target = event.target instanceof Element ? event.target : null;

    if (!target) return;

    // Ignore password, form and editable fields.
    if (
      target.closest(
        "input, textarea, select, [contenteditable='true'], [data-uxmind-ignore]",
      )
    ) {
      return;
    }

    const element = safeElementName(target);

    const payload = {
      session_id: getSessionId(),
      page_url: window.location.href,
      page_path: window.location.pathname,
      x: Math.min(1, Math.max(0, event.clientX / width)),
      y: Math.min(1, Math.max(0, event.clientY / height)),
      viewport_width: width,
      viewport_height: height,
      element_tag: element.tag,
      element_text: element.text,
    };

    fetch(API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(function (error) {
      console.warn("[UX Mind] Click tracking failed:", error);
    });
  }

  document.addEventListener("click", trackClick, {
    capture: true,
    passive: true,
  });

  console.info("[UX Mind] Heatmap tracking enabled.");
})();
