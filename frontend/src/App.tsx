import { useEffect, useState } from "react";
import HeatmapsPage from "./HeatmapsPage";
import {
  Activity,
  BrainCircuit,
  Flame,
  LayoutDashboard,
  RefreshCw,
  Search,
  ArrowLeft,
  Clock3,
  MousePointerClick,
  CalendarDays,
  ChevronRight,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const API = "http://127.0.0.1:8000";

// ============================================================
// TYPES
// ============================================================

type Session = {
  session_id: string;
  first_activity: number;
  last_activity: number;
  duration_seconds: number;
  event_count: number;
  pageview_count?: number;
  click_count?: number;
  page_count: number;
  pages: string[];
  last_page: string;
  risk_score: number;
  label: string;
  reasons: string[];
};

type TimelineEvent = {
  event_id: number;
  event_type: string;
  page: string;
  timestamp: number;
  metadata: Record<string, any>;
};

type FrictionSignal = {
  type: string;
  category: string;
  severity: string;
  count: number;
  description: string;
  evidence: {
    page: string;
    timestamp: number;
    event: string;
  }[];
};

type FrictionSession = {
  session_id: string;
  first_activity: number;
  last_activity: number;
  duration_seconds: number;
  event_count: number;
  pages: string[];
  risk_score: number;
  risk_level: "high" | "medium" | "low";
  signals: FrictionSignal[];
  signal_count: number;
};

type FrictionResponse = {
  total_sessions: number;
  high_risk: number;
  medium_risk: number;
  low_risk: number;
  total_signals: number;
  sessions: FrictionSession[];
};

type ExperienceInsights = {
  project_id: string;
  generated_at: number;
  data_status: "available" | "empty";
  summary: string;
  totals: {
    events: number;
    sessions: number;
    pages: number;
    repeated_clicks: number;
    form_errors: number;
    friction_sessions: number;
  };
  pages: {
    page: string;
    event_count: number;
    pageview_count: number;
    click_count: number;
    session_count: number;
    repeated_click_count: number;
    form_error_count: number;
    opportunity_score: number;
    evidence: string[];
  }[];
  recommendations: {
    id: string;
    priority: "high" | "medium" | "low";
    title: string;
    page: string;
    recommendation: string;
    reason: string;
    evidence: string[];
  }[];
  methodology: string;
};

// ============================================================
// HELPERS
// ============================================================

function formatDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleString();
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;

  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function getRiskClass(level: string) {
  if (level === "high") return "risk-high";
  if (level === "medium") return "risk-medium";
  return "risk-low";
}

// ============================================================
// MAIN APPLICATION
// ============================================================

export default function App() {
  const [page, setPage] = useState("overview");

  const [overview, setOverview] = useState<any>(null);

  const [sessions, setSessions] = useState<Session[]>([]);
  const [selected, setSelected] = useState<Session | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("risk");
  const [loading, setLoading] = useState(false);

  const [frictionData, setFrictionData] = useState<FrictionResponse | null>(
    null,
  );

  const [frictionLoading, setFrictionLoading] = useState(false);

  const [selectedFriction, setSelectedFriction] =
    useState<FrictionSession | null>(null);

  const [error, setError] = useState("");
  const [insights, setInsights] = useState<ExperienceInsights | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);

  // ----------------------------------------------------------
  // LOAD OVERVIEW
  // ----------------------------------------------------------

  async function loadOverview() {
    try {
      const response = await fetch(`${API}/api/analytics/overview`);

      if (!response.ok) {
        throw new Error("Could not load overview");
      }

      setOverview(await response.json());
      setError("");
    } catch {
      setError(
        "Unable to connect to the backend. Check that FastAPI is running.",
      );
    }
  }

  // ----------------------------------------------------------
  // LOAD SESSIONS
  // ----------------------------------------------------------

  async function loadSessions() {
    setLoading(true);

    try {
      const params = new URLSearchParams({
        sort_by: sort,
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const response = await fetch(
        `${API}/api/analytics/sessions?${params.toString()}`,
      );

      if (!response.ok) {
        throw new Error("Could not load sessions");
      }

      setSessions(await response.json());
      setError("");
    } catch {
      setError("Unable to load sessions. Check the backend.");
    } finally {
      setLoading(false);
    }
  }

  // ----------------------------------------------------------
  // LOAD SESSION DETAILS
  // ----------------------------------------------------------

  async function openSession(session: Session) {
    setSelected(session);
    setTimeline([]);

    try {
      const response = await fetch(
        `${API}/api/analytics/sessions/${encodeURIComponent(
          session.session_id,
        )}`,
      );

      if (!response.ok) {
        throw new Error("Session details unavailable");
      }

      const data = await response.json();

      setSelected(data.session);
      setTimeline(data.timeline);
    } catch {
      setError("Unable to load this session's event timeline.");
    }
  }

  // ----------------------------------------------------------
  // LOAD FRICTION ANALYSIS
  // ----------------------------------------------------------

  async function loadFriction() {
    setFrictionLoading(true);

    try {
      const response = await fetch(`${API}/api/analytics/friction`);

      if (!response.ok) {
        throw new Error("Unable to load friction analysis");
      }

      const data: FrictionResponse = await response.json();

      setFrictionData(data);
      setError("");
    } catch {
      setError("Unable to load friction analysis. Check the backend API.");
    } finally {
      setFrictionLoading(false);
    }
  }

  async function loadInsights() {
    setInsightsLoading(true);
    try {
      const response = await fetch(`${API}/api/analytics/insights`);
      if (!response.ok) throw new Error("Unable to load insights");
      setInsights(await response.json());
      setError("");
    } catch {
      setError("Unable to load Experience Insights. Check the backend API.");
    } finally {
      setInsightsLoading(false);
    }
  }

  // ----------------------------------------------------------
  // REFRESH
  // ----------------------------------------------------------

  async function refresh() {
    const tasks = [loadOverview()];

    if (page === "sessions") {
      tasks.push(loadSessions());
    }

    if (page === "friction") tasks.push(loadFriction());
    if (page === "insights") tasks.push(loadInsights());

    await Promise.all(tasks);
  }

  // ----------------------------------------------------------
  // EFFECTS
  // ----------------------------------------------------------

  useEffect(() => {
    if (page === "sessions") loadSessions();
  }, [page, search, sort]);

  useEffect(() => {
    if (page === "friction") loadFriction();
  }, [page]);

  useEffect(() => {
    if (page === "insights") loadInsights();
  }, [page]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      loadOverview();
      if (page === "sessions") loadSessions();
      if (page === "friction") loadFriction();
      if (page === "insights") loadInsights();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [page, search, sort]);

  // NAVIGATION
  // ----------------------------------------------------------

  const nav = [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
    },
    {
      id: "sessions",
      label: "Sessions",
      icon: Activity,
    },
    {
      id: "friction",
      label: "Friction analysis",
      icon: BrainCircuit,
    },
    {
      id: "heatmaps",
      label: "Heatmaps",
      icon: Flame,
    },
    {
      id: "insights",
      label: "AI Experience Insights",
      icon: BrainCircuit,
    },
  ];

  // ==========================================================
  // APPLICATION LAYOUT
  // ==========================================================

  return (
    <div className="shell">
      <aside>
        <h2>✳ ux mind</h2>

        <small>EXPERIENCE INTELLIGENCE</small>

        <p>WORKSPACE</p>

        <button className="workspace-button">◉ Demo Store</button>

        <p>ANALYTICS</p>

        {nav.map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              className={page === item.id ? "active" : ""}
              onClick={() => {
                setPage(item.id);
                setSelected(null);
                setSelectedFriction(null);
                setError("");
              }}
            >
              <Icon size={17} />
              {item.label}
            </button>
          );
        })}

        <div className="bottom">
          LOCAL WORKSPACE
          <br />
          Your data stays on this computer.
        </div>
      </aside>

      <main>
        <header>
          <span>
            Workspace /{" "}
            <b>
              {selected || selectedFriction
                ? "Session details"
                : nav.find((x) => x.id === page)?.label}
            </b>
          </span>

          <button onClick={refresh}>
            <RefreshCw size={14} />
            Refresh
          </button>
        </header>

        <section>
          {error && <p className="error">{error}</p>}

          {page === "overview" && (
            <OverviewPage overview={overview} sessions={sessions} />
          )}

          {page === "sessions" && (
            <>
              {selected ? (
                <SessionDetails
                  session={selected}
                  timeline={timeline}
                  onBack={() => setSelected(null)}
                />
              ) : (
                <SessionsPage
                  sessions={sessions}
                  search={search}
                  setSearch={setSearch}
                  sort={sort}
                  setSort={setSort}
                  loading={loading}
                  onSelect={openSession}
                />
              )}
            </>
          )}

          {page === "friction" && (
            <FrictionPage
              data={frictionData}
              loading={frictionLoading}
              selected={selectedFriction}
              setSelected={setSelectedFriction}
              onRefresh={loadFriction}
            />
          )}

          {page === "heatmaps" && <HeatmapsPage />}

          {page === "insights" && (
            <ExperienceInsightsPage
              data={insights}
              loading={insightsLoading}
              onRefresh={loadInsights}
            />
          )}

          <footer>UX MIND · LOCAL DEVELOPMENT · NO CLOUD SERVICES</footer>
        </section>
      </main>
    </div>
  );
}

// ============================================================
// OVERVIEW PAGE
// ============================================================

function OverviewPage({ overview, sessions }: any) {
  const metrics = [
    [Activity, "Tracked events", overview?.total_events ?? 0],
    [LayoutDashboard, "User sessions", overview?.total_sessions ?? 0],
    [Flame, "Friction signals", overview?.high_friction ?? 0],
    [BrainCircuit, "Average risk", `${overview?.average_risk ?? 0}%`],
  ];

  return (
    <>
      <small className="eyebrow">PRODUCT ANALYTICS · LOCAL BUILD</small>

      <h1>
        Understand your users.
        <br />
        Improve every experience.
      </h1>

      <p className="muted">
        Behavioral signals that help discover where digital experiences can
        improve.
      </p>

      <div className="notice">
        ✦ Experimental ML: scores use synthetic training data and must be
        validated against real user feedback.
      </div>

      <div className="metrics">
        {metrics.map(([Icon, name, value]: any) => (
          <article key={name}>
            <span>
              {name}
              <Icon size={18} />
            </span>

            <strong>{value}</strong>

            <small>Local analytics</small>
          </article>
        ))}
      </div>

      <div className="panels">
        <article>
          <h3>Interaction overview</h3>

          <div className="chart">
            {overview?.event_breakdown?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.event_breakdown}>
                  <XAxis dataKey="event" stroke="#91a0b8" />
                  <YAxis stroke="#91a0b8" />
                  <Tooltip />
                  <Bar dataKey="count" fill="#8c7cf5" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="muted">
                No events yet. Open the demo website and interact.
              </p>
            )}
          </div>
        </article>

        <article>
          <h3>Top pages</h3>

          {overview?.top_pages?.map((item: any) => (
            <p className="line" key={item.page}>
              {item.page}
              <b>{item.events} events</b>
            </p>
          ))}
        </article>
      </div>

      <article className="sessions">
        <h3>Sessions to investigate</h3>

        {sessions.slice(0, 5).map((item: Session) => (
          <p className="line" key={item.session_id}>
            <span>
              {item.session_id.slice(0, 16)}
              <small>{item.reasons.join(" · ")}</small>
            </span>

            <b className={item.risk_score >= 50 ? "high" : "low"}>
              {item.risk_score} / 100
            </b>
          </p>
        ))}

        {!sessions.length && <p className="muted">No sessions recorded yet.</p>}
      </article>
    </>
  );
}

// ============================================================
// SESSIONS PAGE
// ============================================================

function SessionsPage({
  sessions,
  search,
  setSearch,
  sort,
  setSort,
  loading,
  onSelect,
}: any) {
  const totalEvents = sessions.reduce(
    (sum: number, item: Session) => sum + item.event_count,
    0,
  );

  const averageDuration = sessions.length
    ? sessions.reduce(
        (sum: number, item: Session) => sum + item.duration_seconds,
        0,
      ) / sessions.length
    : 0;

  const flagged = sessions.filter(
    (item: Session) => item.risk_score >= 50,
  ).length;

  return (
    <>
      <small className="eyebrow">BEHAVIOR ANALYTICS</small>

      <h1>Sessions Explorer</h1>

      <p className="muted">
        Understand how visitors interact with your website.
      </p>

      <div className="session-stats">
        <Stat icon={<Activity />} label="Sessions" value={sessions.length} />

        <Stat icon={<MousePointerClick />} label="Events" value={totalEvents} />

        <Stat
          icon={<Clock3 />}
          label="Average duration"
          value={formatDuration(Math.round(averageDuration))}
        />

        <Stat icon={<Flame />} label="Flagged sessions" value={flagged} />
      </div>

      <div className="sessions-toolbar">
        <div className="search-box">
          <Search size={16} />

          <input
            placeholder="Search session ID or page..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="risk">Highest risk</option>
          <option value="recent">Most recent</option>
          <option value="events">Most events</option>
        </select>
      </div>

      <article className="table-card">
        <div className="table-heading">
          <h3>Recorded sessions</h3>

          <span>{loading ? "Loading..." : `${sessions.length} results`}</span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>SESSION</th>
                <th>FIRST ACTIVITY</th>
                <th>DURATION</th>
                <th>EVENTS</th>
                <th>PAGE VIEWS</th>
                <th>CLICKS</th>
                <th>PAGES</th>
                <th>RISK SCORE</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {sessions.map((item: Session) => (
                <tr
                  key={item.session_id}
                  onClick={() => onSelect(item)}
                  className="clickable-row"
                >
                  <td className="session-id">{item.session_id.slice(0, 16)}</td>

                  <td>{formatDate(item.first_activity)}</td>

                  <td>{formatDuration(item.duration_seconds)}</td>

                  <td>{item.event_count}</td>
                  <td>{item.pageview_count ?? 0}</td>
                  <td>{item.click_count ?? 0}</td>
                  <td>{item.page_count}</td>

                  <td>
                    <span
                      className={`risk-pill ${
                        item.risk_score >= 50 ? "risk-high" : "risk-low"
                      }`}
                    >
                      {item.risk_score} / 100
                    </span>
                  </td>

                  <td>
                    <ChevronRight size={16} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!sessions.length && !loading && (
          <div className="empty-state">
            <Activity size={30} />
            <h3>No sessions found</h3>
            <p>Open your demo website and generate some interactions.</p>
          </div>
        )}
      </article>
    </>
  );
}

// ============================================================
// REUSABLE STAT CARD
// ============================================================

function Stat({ icon, label, value }: any) {
  return (
    <article className="stat-card">
      <span>{icon}</span>
      <small>{label}</small>
      <strong>{value}</strong>
    </article>
  );
}

// ============================================================
// SESSION DETAILS
// ============================================================

function SessionDetails({
  session,
  timeline,
  onBack,
}: {
  session: Session;
  timeline: TimelineEvent[];
  onBack: () => void;
}) {
  return (
    <>
      <button className="back-button" onClick={onBack}>
        <ArrowLeft size={16} />
        Back to sessions
      </button>

      <small className="eyebrow">SESSION INVESTIGATION</small>

      <h1>Session details</h1>

      <p className="muted">{session.session_id}</p>

      <div className="session-stats">
        <Stat icon={<Activity />} label="Events" value={session.event_count} />

        <Stat
          icon={<Clock3 />}
          label="Duration"
          value={formatDuration(session.duration_seconds)}
        />

        <Stat
          icon={<CalendarDays />}
          label="Pages visited"
          value={session.page_count}
        />

        <Stat
          icon={<Flame />}
          label="Risk score"
          value={`${session.risk_score}/100`}
        />
      </div>

      <article className="detail-card">
        <h3>Session information</h3>

        <p className="line">
          Started <b>{formatDate(session.first_activity)}</b>
        </p>

        <p className="line">
          Last activity <b>{formatDate(session.last_activity)}</b>
        </p>

        <p className="line">
          Last page <b>{session.last_page}</b>
        </p>

        <p className="line">
          Assessment <b>{session.label}</b>
        </p>

        <p className="line">
          Potential friction <b>{session.reasons.join(", ")}</b>
        </p>
      </article>

      <article className="detail-card">
        <h3>Activity timeline</h3>

        {!timeline.length && (
          <p className="muted">No events available for this session.</p>
        )}

        <div className="timeline">
          {timeline.map((event) => (
            <div className="timeline-item" key={event.event_id}>
              <div className="timeline-dot" />

              <div className="timeline-content">
                <div className="timeline-top">
                  <b>{event.event_type}</b>
                  <small>{formatDate(event.timestamp)}</small>
                </div>

                <p>{event.page}</p>

                {Object.keys(event.metadata || {}).length > 0 && (
                  <pre>{JSON.stringify(event.metadata, null, 2)}</pre>
                )}
              </div>
            </div>
          ))}
        </div>
      </article>
    </>
  );
}

// ============================================================
// FRICTION ANALYSIS PAGE
// ============================================================

function FrictionPage({
  data,
  loading,
  selected,
  setSelected,
  onRefresh,
}: {
  data: FrictionResponse | null;
  loading: boolean;
  selected: FrictionSession | null;
  setSelected: (value: FrictionSession | null) => void;
  onRefresh: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const sessions = data?.sessions || [];

  const filtered = sessions.filter((session) => {
    const matchesQuery =
      session.session_id.toLowerCase().includes(query.toLowerCase()) ||
      session.pages.some((page) =>
        page.toLowerCase().includes(query.toLowerCase()),
      ) ||
      session.signals.some((signal) =>
        signal.type.toLowerCase().includes(query.toLowerCase()),
      );

    const matchesFilter = filter === "all" || session.risk_level === filter;

    return matchesQuery && matchesFilter;
  });

  // ----------------------------------------------------------
  // SESSION INVESTIGATION
  // ----------------------------------------------------------

  if (selected) {
    return (
      <>
        <button className="back-button" onClick={() => setSelected(null)}>
          <ArrowLeft size={16} />
          Back to friction analysis
        </button>

        <small className="eyebrow">FRICTION INVESTIGATION</small>

        <h1>Session risk report</h1>

        <p className="muted">{selected.session_id}</p>

        <div className="session-stats">
          <Stat
            icon={<Flame />}
            label="Risk score"
            value={`${selected.risk_score}/100`}
          />

          <Stat
            icon={<Activity />}
            label="Detected signals"
            value={selected.signal_count}
          />

          <Stat
            icon={<MousePointerClick />}
            label="Events"
            value={selected.event_count}
          />

          <Stat
            icon={<Clock3 />}
            label="Duration"
            value={formatDuration(selected.duration_seconds)}
          />
        </div>

        <article className="friction-detail-card">
          <div className="friction-detail-heading">
            <h3>Risk assessment</h3>

            <span className={`risk-pill ${getRiskClass(selected.risk_level)}`}>
              {selected.risk_level.toUpperCase()} RISK
            </span>
          </div>

          <div className="risk-meter">
            <div
              className={`risk-meter-fill ${getRiskClass(selected.risk_level)}`}
              style={{
                width: `${Math.min(100, Math.max(0, selected.risk_score))}%`,
              }}
            />
          </div>

          <p className="muted">
            This score is an experimental model output. Review the underlying
            evidence before drawing conclusions.
          </p>
        </article>

        <article className="friction-detail-card">
          <h3>Detected friction signals</h3>

          {!selected.signals.length && (
            <div className="empty-state">
              <Activity size={28} />
              <h3>No friction signals detected</h3>
              <p>
                No configured friction rules were triggered for this session.
              </p>
            </div>
          )}

          {selected.signals.map((signal, index) => (
            <div className="signal-detail" key={`${signal.type}-${index}`}>
              <div className="signal-detail-top">
                <div>
                  <span
                    className={`signal-indicator ${getRiskClass(
                      signal.severity,
                    )}`}
                  />

                  <b>{signal.type}</b>
                </div>

                <span className={`risk-pill ${getRiskClass(signal.severity)}`}>
                  {signal.severity}
                </span>
              </div>

              <p>{signal.description}</p>

              <small>Occurrences: {signal.count}</small>

              <div className="evidence-list">
                <b>Evidence</b>

                {signal.evidence.map((item, i) => (
                  <div className="evidence-row" key={i}>
                    <span>{item.event}</span>
                    <span>{item.page}</span>

                    <small>{formatDate(item.timestamp)}</small>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </article>

        <article className="friction-detail-card">
          <h3>Pages visited</h3>

          <div className="page-tags">
            {selected.pages.map((page) => (
              <span key={page}>{page}</span>
            ))}
          </div>

          <p className="muted">
            First activity: {formatDate(selected.first_activity)}
          </p>

          <p className="muted">
            Last activity: {formatDate(selected.last_activity)}
          </p>
        </article>
      </>
    );
  }

  // ----------------------------------------------------------
  // FRICTION DASHBOARD
  // ----------------------------------------------------------

  return (
    <>
      <small className="eyebrow">BEHAVIORAL INTELLIGENCE</small>

      <h1>Friction Analysis</h1>

      <p className="muted">
        Identify interaction patterns that may indicate problems in the user
        experience.
      </p>

      <div className="friction-notice">
        <BrainCircuit size={17} />

        <span>
          Experimental analysis. Signals are based on tracked interaction
          patterns, not confirmed user frustration.
        </span>
      </div>

      <div className="session-stats">
        <Stat
          icon={<Activity />}
          label="Analyzed sessions"
          value={data?.total_sessions ?? 0}
        />

        <Stat icon={<Flame />} label="High risk" value={data?.high_risk ?? 0} />

        <Stat
          icon={<BrainCircuit />}
          label="Medium risk"
          value={data?.medium_risk ?? 0}
        />

        <Stat
          icon={<MousePointerClick />}
          label="Total signals"
          value={data?.total_signals ?? 0}
        />
      </div>

      {/* SEARCH AND FILTER */}

      <div className="friction-toolbar">
        <div className="search-box">
          <Search size={16} />

          <input
            placeholder="Search session, page or signal..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">All risk levels</option>
          <option value="high">High risk</option>
          <option value="medium">Medium risk</option>
          <option value="low">Low risk</option>
        </select>

        <button
          className="refresh-button"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={14} />
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {/* RISK DISTRIBUTION */}

      <article className="friction-summary">
        <div className="friction-summary-heading">
          <h3>Risk distribution</h3>

          <span>{data?.total_sessions ?? 0} sessions</span>
        </div>

        {[
          {
            label: "High",
            count: data?.high_risk ?? 0,
            css: "risk-high",
          },
          {
            label: "Medium",
            count: data?.medium_risk ?? 0,
            css: "risk-medium",
          },
          {
            label: "Low",
            count: data?.low_risk ?? 0,
            css: "risk-low",
          },
        ].map((item) => {
          const percentage = data?.total_sessions
            ? (item.count / data.total_sessions) * 100
            : 0;

          return (
            <div className="distribution-row" key={item.label}>
              <span>{item.label}</span>

              <div className="distribution-track">
                <div
                  className={`distribution-fill ${item.css}`}
                  style={{
                    width: `${percentage}%`,
                  }}
                />
              </div>

              <b>{item.count}</b>
            </div>
          );
        })}
      </article>

      {/* SESSIONS TABLE */}

      <article className="friction-table-card">
        <div className="table-heading">
          <h3>Sessions requiring investigation</h3>

          <span>{loading ? "Loading..." : `${filtered.length} results`}</span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>SESSION</th>
                <th>RISK LEVEL</th>
                <th>RISK SCORE</th>
                <th>SIGNALS</th>
                <th>EVENTS</th>
                <th>LAST ACTIVITY</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((session) => (
                <tr
                  key={session.session_id}
                  className="clickable-row"
                  onClick={() => setSelected(session)}
                >
                  <td className="session-id">
                    {session.session_id.slice(0, 16)}
                  </td>

                  <td>
                    <span
                      className={`risk-pill ${getRiskClass(
                        session.risk_level,
                      )}`}
                    >
                      {session.risk_level}
                    </span>
                  </td>

                  <td>{session.risk_score}/100</td>

                  <td>{session.signal_count}</td>

                  <td>{session.event_count}</td>

                  <td>{formatDate(session.last_activity)}</td>

                  <td>
                    <ChevronRight size={16} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!filtered.length && !loading && (
          <div className="empty-state">
            <BrainCircuit size={30} />

            <h3>No matching sessions</h3>

            <p>Try another search or generate more demo interactions.</p>
          </div>
        )}
      </article>
    </>
  );
}

// ============================================================
// AI EXPERIENCE INSIGHTS PAGE
// ============================================================

function ExperienceInsightsPage({
  data,
  loading,
  onRefresh,
}: {
  data: ExperienceInsights | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const [priority, setPriority] = useState("all");
  const [selectedPage, setSelectedPage] = useState("all");

  const recommendations = (data?.recommendations ?? []).filter(
    (item) =>
      (priority === "all" || item.priority === priority) &&
      (selectedPage === "all" || item.page === selectedPage),
  );

  const pages = data?.pages ?? [];
  const totals = data?.totals;
  const repeatedRate =
    totals && totals.events > 0
      ? Math.round((totals.repeated_clicks / totals.events) * 100)
      : 0;

  const panel = {
    background: "#111c2d",
    border: "1px solid #29384d",
    borderRadius: 16,
    padding: 22,
    boxShadow: "0 8px 24px rgba(0,0,0,.12)",
  } as const;

  const muted = { color: "#94a3b8" } as const;
  const labelStyle = {
    color: "#9eacc0",
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: ".04em",
    textTransform: "uppercase" as const,
  };

  const scoreColor = (score: number) =>
    score >= 60 ? "#fb7185" : score >= 25 ? "#fbbf24" : "#34d399";

  const priorityColor = (value: string) =>
    value === "high" ? "#fb7185" : value === "medium" ? "#fbbf24" : "#34d399";

  return (
    <div style={{ display: "grid", gap: 22, color: "#e5edf8" }}>
      <section
        style={{
          ...panel,
          background:
            "radial-gradient(circle at 90% 10%, rgba(129,140,248,.20), transparent 35%), linear-gradient(125deg,#17243a,#111c2d)",
          padding: 28,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 18,
            flexWrap: "wrap",
          }}
        >
          <div style={{ maxWidth: 760 }}>
            <div style={{ ...labelStyle, color: "#a5b4fc", marginBottom: 12 }}>
              PRODUCT EXPERIENCE / ANALYTICS REPORT
            </div>
            <h1 style={{ fontSize: 30, lineHeight: 1.2, margin: "0 0 10px" }}>
              AI Experience Insights
            </h1>
            <p style={{ ...muted, fontSize: 14, lineHeight: 1.7, margin: 0 }}>
              Understand where visitors interact, identify unusual interaction
              patterns, and turn the recorded evidence into practical UX
              investigation tasks.
            </p>
          </div>
          <button
            className="refresh-button"
            onClick={onRefresh}
            disabled={loading}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "11px 16px",
              borderRadius: 9,
              whiteSpace: "nowrap",
            }}
          >
            <RefreshCw size={15} />
            {loading ? "Updating report..." : "Refresh report"}
          </button>
        </div>
        <div
          style={{
            display: "flex",
            gap: 9,
            flexWrap: "wrap",
            marginTop: 22,
          }}
        >
          <span
            style={{
              color: "#c7d2fe",
              background: "rgba(99,102,241,.15)",
              border: "1px solid rgba(129,140,248,.25)",
              padding: "6px 10px",
              borderRadius: 30,
              fontSize: 11,
            }}
          >
            Project: {data?.project_id ?? "demo-project"}
          </span>
          <span
            style={{
              color: "#cbd5e1",
              background: "rgba(148,163,184,.10)",
              border: "1px solid rgba(148,163,184,.18)",
              padding: "6px 10px",
              borderRadius: 30,
              fontSize: 11,
            }}
          >
            {data?.generated_at
              ? `Last generated: ${formatDate(data.generated_at)}`
              : "Waiting for report data"}
          </span>
          <span
            style={{
              color: data?.data_status === "empty" ? "#fbbf24" : "#6ee7b7",
              background: "rgba(16,185,129,.09)",
              border: "1px solid rgba(16,185,129,.18)",
              padding: "6px 10px",
              borderRadius: 30,
              fontSize: 11,
            }}
          >
            {data?.data_status === "empty"
              ? "No activity detected"
              : data
                ? "Tracking data available"
                : "Loading data"}
          </span>
        </div>
      </section>

      {data?.data_status === "empty" && (
        <section
          style={{
            ...panel,
            borderColor: "#8a6a2b",
            background: "rgba(120,82,20,.12)",
          }}
        >
          <b style={{ color: "#fcd34d" }}>No analytics activity yet</b>
          <p
            style={{
              ...muted,
              margin: "7px 0 0",
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            Open the Northstar demo store in another tab, browse products, use
            search and filters, add items to the cart, and then refresh this
            report. This page only describes events that the SDK has actually
            sent to the backend.
          </p>
        </section>
      )}

      <section>
        <div style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: 17, margin: 0 }}>Experience at a glance</h2>
          <p style={{ ...muted, fontSize: 12, margin: "5px 0 0" }}>
            Counts below are calculated from events currently stored for this
            project.
          </p>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))",
            gap: 14,
          }}
        >
          {[
            {
              icon: <Activity size={19} />,
              title: "Recorded events",
              value: totals?.events ?? 0,
              note: "All events received by the backend",
              tint: "#a5b4fc",
            },
            {
              icon: <LayoutDashboard size={19} />,
              title: "User sessions",
              value: totals?.sessions ?? 0,
              note: "Distinct visitor sessions",
              tint: "#67e8f9",
            },
            {
              icon: <MousePointerClick size={19} />,
              title: "Repeated clicks",
              value: totals?.repeated_clicks ?? 0,
              note: `${repeatedRate}% of recorded events`,
              tint: "#fbbf24",
            },
            {
              icon: <BrainCircuit size={19} />,
              title: "UX recommendations",
              value: data?.recommendations.length ?? 0,
              note: "Suggested investigation tasks",
              tint: "#c4b5fd",
            },
          ].map((metric) => (
            <article key={metric.title} style={{ ...panel, padding: 19 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  color: metric.tint,
                }}
              >
                {metric.icon}
                <span style={labelStyle}>{metric.title}</span>
              </div>
              <div
                style={{
                  fontSize: 32,
                  fontWeight: 750,
                  letterSpacing: "-1px",
                  marginTop: 15,
                }}
              >
                {metric.value.toLocaleString()}
              </div>
              <p style={{ ...muted, fontSize: 11, margin: "5px 0 0" }}>
                {metric.note}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section style={{ ...panel, display: "grid", gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 17, margin: 0 }}>
            What the data is telling us
          </h2>
          <p style={{ ...muted, fontSize: 12, margin: "5px 0 0" }}>
            A plain-language summary of the current tracking snapshot.
          </p>
        </div>
        <p style={{ fontSize: 14, lineHeight: 1.8, margin: 0 }}>
          {data?.summary ??
            (loading
              ? "Analyzing recorded activity..."
              : "No insight data has been loaded.")}
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
            gap: 10,
          }}
        >
          {[
            ["Pages observed", totals?.pages ?? pages.length],
            ["Form error markers", totals?.form_errors ?? 0],
            ["Sessions with friction", totals?.friction_sessions ?? 0],
          ].map(([name, value]) => (
            <div
              key={String(name)}
              style={{
                background: "#0c1625",
                border: "1px solid #26364a",
                borderRadius: 10,
                padding: 13,
              }}
            >
              <div style={{ ...muted, fontSize: 11 }}>{name}</div>
              <div style={{ fontSize: 21, fontWeight: 700, marginTop: 4 }}>
                {Number(value).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ ...panel }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 18,
          }}
        >
          <div>
            <h2 style={{ fontSize: 17, margin: 0 }}>
              Page-level experience analysis
            </h2>
            <p style={{ ...muted, fontSize: 12, margin: "5px 0 0" }}>
              Compare activity and friction signals across the pages visitors
              used.
            </p>
          </div>
          <span style={{ ...muted, fontSize: 12 }}>
            {pages.length} pages observed
          </span>
        </div>

        {pages.length === 0 ? (
          <div
            style={{ ...muted, padding: 25, textAlign: "center", fontSize: 13 }}
          >
            No page-level evidence available yet.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {pages.map((item) => {
              const color = scoreColor(item.opportunity_score);
              const maxActivity = Math.max(
                1,
                ...pages.map((p) => p.event_count),
              );
              return (
                <article
                  key={item.page}
                  style={{
                    background: "#0c1625",
                    border: "1px solid #26364a",
                    borderRadius: 12,
                    padding: 17,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      flexWrap: "wrap",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          color: "#c4b5fd",
                          fontSize: 14,
                          fontWeight: 700,
                        }}
                      >
                        {item.page}
                      </div>
                      <div style={{ ...muted, fontSize: 11, marginTop: 4 }}>
                        {item.session_count} sessions · {item.pageview_count}{" "}
                        page views · {item.event_count} total events
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ color, fontSize: 23, fontWeight: 800 }}>
                        {item.opportunity_score}
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 500,
                            color: "#94a3b8",
                          }}
                        >
                          /100
                        </span>
                      </div>
                      <div
                        style={{
                          color,
                          fontSize: 10,
                          fontWeight: 700,
                          textTransform: "uppercase",
                        }}
                      >
                        {item.opportunity_score >= 60
                          ? "Investigate first"
                          : item.opportunity_score >= 25
                            ? "Review"
                            : "Lower signal"}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      height: 6,
                      borderRadius: 10,
                      background: "#263449",
                      margin: "14px 0 16px",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${Math.min(100, Math.max(0, item.opportunity_score))}%`,
                        background: color,
                        borderRadius: 10,
                      }}
                    />
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit,minmax(115px,1fr))",
                      gap: 9,
                    }}
                  >
                    {[
                      ["Clicks", item.click_count],
                      ["Repeated clicks", item.repeated_click_count],
                      ["Form errors", item.form_error_count],
                    ].map(([name, value]) => (
                      <div
                        key={String(name)}
                        style={{
                          borderLeft: "2px solid #33465f",
                          paddingLeft: 10,
                        }}
                      >
                        <div style={{ ...muted, fontSize: 10 }}>{name}</div>
                        <div
                          style={{
                            fontSize: 17,
                            fontWeight: 700,
                            marginTop: 3,
                          }}
                        >
                          {Number(value).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ ...muted, fontSize: 11, marginTop: 13 }}>
                    Relative event volume
                    <div
                      style={{
                        height: 5,
                        background: "#263449",
                        borderRadius: 8,
                        marginTop: 6,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${(item.event_count / maxActivity) * 100}%`,
                          background: "#818cf8",
                          borderRadius: 8,
                        }}
                      />
                    </div>
                  </div>
                  {item.evidence?.length > 0 && (
                    <div
                      style={{
                        marginTop: 13,
                        paddingTop: 12,
                        borderTop: "1px solid #263449",
                      }}
                    >
                      <div
                        style={{ ...labelStyle, fontSize: 10, marginBottom: 7 }}
                      >
                        Observed evidence
                      </div>
                      {item.evidence.map((entry, index) => (
                        <div
                          key={`${item.page}-evidence-${index}`}
                          style={{ ...muted, fontSize: 11, lineHeight: 1.6 }}
                        >
                          • {entry}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
        <p
          style={{
            ...muted,
            fontSize: 11,
            lineHeight: 1.6,
            margin: "16px 0 0",
          }}
        >
          Opportunity score is a heuristic prioritization signal, not a measured
          satisfaction score or proof that a page is broken. Review the event
          evidence before changing the product.
        </p>
      </section>

      <section style={{ ...panel }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 15,
          }}
        >
          <div>
            <h2 style={{ fontSize: 17, margin: 0 }}>Recommended UX actions</h2>
            <p style={{ ...muted, fontSize: 12, margin: "5px 0 0" }}>
              Each recommendation includes the reason and evidence that
              triggered it.
            </p>
          </div>
          <span style={{ ...muted, fontSize: 12 }}>
            {recommendations.length} shown / {data?.recommendations.length ?? 0}{" "}
            total
          </span>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            marginBottom: 18,
          }}
        >
          <label style={{ ...muted, fontSize: 11, display: "grid", gap: 6 }}>
            PRIORITY
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              style={{
                minWidth: 155,
                padding: "10px 12px",
                borderRadius: 8,
                color: "#e5edf8",
                background: "#0c1625",
                border: "1px solid #34445a",
              }}
            >
              <option value="all">All priorities</option>
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
          </label>
          <label style={{ ...muted, fontSize: 11, display: "grid", gap: 6 }}>
            PAGE
            <select
              value={selectedPage}
              onChange={(event) => setSelectedPage(event.target.value)}
              style={{
                minWidth: 180,
                padding: "10px 12px",
                borderRadius: 8,
                color: "#e5edf8",
                background: "#0c1625",
                border: "1px solid #34445a",
              }}
            >
              <option value="all">All pages</option>
              {pages.map((item) => (
                <option key={item.page} value={item.page}>
                  {item.page}
                </option>
              ))}
            </select>
          </label>
        </div>

        {recommendations.length === 0 ? (
          <div
            style={{ ...muted, textAlign: "center", padding: 28, fontSize: 13 }}
          >
            No recommendations match these filters.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 13 }}>
            {recommendations.map((item, index) => {
              const color = priorityColor(item.priority);
              return (
                <article
                  key={item.id}
                  style={{
                    background: "#0c1625",
                    border: "1px solid #2b3a50",
                    borderLeft: `4px solid ${color}`,
                    borderRadius: 12,
                    padding: 18,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      alignItems: "flex-start",
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: 11,
                        alignItems: "flex-start",
                      }}
                    >
                      <span
                        style={{
                          display: "grid",
                          placeItems: "center",
                          width: 28,
                          height: 28,
                          flex: "0 0 28px",
                          borderRadius: 8,
                          background: `${color}20`,
                          color,
                          fontSize: 12,
                          fontWeight: 800,
                        }}
                      >
                        {index + 1}
                      </span>
                      <div>
                        <h3 style={{ fontSize: 14, margin: "3px 0 5px" }}>
                          {item.title}
                        </h3>
                        <div style={{ ...muted, fontSize: 11 }}>
                          Affected page:{" "}
                          <span style={{ color: "#c4b5fd" }}>{item.page}</span>
                        </div>
                      </div>
                    </div>
                    <span
                      style={{
                        color,
                        background: `${color}18`,
                        border: `1px solid ${color}55`,
                        borderRadius: 30,
                        padding: "5px 10px",
                        fontSize: 10,
                        fontWeight: 800,
                        textTransform: "uppercase",
                      }}
                    >
                      {item.priority} priority
                    </span>
                  </div>

                  <div
                    style={{
                      margin: "16px 0 12px",
                      padding: 14,
                      background: "rgba(129,140,248,.07)",
                      border: "1px solid rgba(129,140,248,.16)",
                      borderRadius: 9,
                    }}
                  >
                    <div
                      style={{
                        ...labelStyle,
                        color: "#a5b4fc",
                        fontSize: 10,
                        marginBottom: 6,
                      }}
                    >
                      Suggested action
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.7, margin: 0 }}>
                      {item.recommendation}
                    </p>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
                      gap: 14,
                    }}
                  >
                    <div>
                      <div
                        style={{ ...labelStyle, fontSize: 10, marginBottom: 6 }}
                      >
                        Why this was flagged
                      </div>
                      <p
                        style={{
                          ...muted,
                          fontSize: 12,
                          lineHeight: 1.7,
                          margin: 0,
                        }}
                      >
                        {item.reason}
                      </p>
                    </div>
                    <div>
                      <div
                        style={{ ...labelStyle, fontSize: 10, marginBottom: 6 }}
                      >
                        Supporting evidence
                      </div>
                      {item.evidence.length ? (
                        item.evidence.map((entry, evidenceIndex) => (
                          <div
                            key={`${item.id}-evidence-${evidenceIndex}`}
                            style={{
                              ...muted,
                              fontSize: 11,
                              lineHeight: 1.65,
                              marginBottom: 4,
                            }}
                          >
                            • {entry}
                          </div>
                        ))
                      ) : (
                        <p style={{ ...muted, fontSize: 11, margin: 0 }}>
                          No additional evidence was returned.
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section style={{ ...panel, background: "#0e1929" }}>
        <h2 style={{ fontSize: 15, margin: "0 0 8px" }}>
          How to interpret this report
        </h2>
        <div style={{ ...muted, fontSize: 12, lineHeight: 1.8 }}>
          {data?.methodology ||
            "This report uses locally stored SDK events and rule-based heuristics to identify patterns for further investigation."}
        </div>
        <p
          style={{
            color: "#71839c",
            fontSize: 11,
            lineHeight: 1.7,
            margin: "12px 0 0",
          }}
        >
          Important: UX Mind currently generates local heuristic insights.
          Repeated clicks can indicate hesitation, but may also be intentional.
          Treat scores and recommendations as investigation guidance, not
          confirmed user frustration or causal findings.
        </p>
      </section>
    </div>
  );
}
