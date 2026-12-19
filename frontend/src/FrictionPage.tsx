import { useMemo, useState } from "react";

import {
  AlertTriangle,
  BrainCircuit,
  RefreshCw,
  Search,
  ShieldCheck,
  Flame,
  Clock3,
  MousePointerClick,
  ChevronRight,
  ArrowLeft,
  Activity,
} from "lucide-react";

type Evidence = {
  page: string;
  timestamp: number;
  event: string;
  target?: string;
};

type Signal = {
  type: string;
  category: string;
  severity: "low" | "medium" | "high";
  count: number;
  description: string;
  evidence: Evidence[];
};

type FrictionSession = {
  session_id: string;
  first_activity: number;
  last_activity: number;
  duration_seconds: number;
  event_count: number;
  pages: string[];
  risk_score: number;
  risk_level: "low" | "medium" | "high";
  signals: Signal[];
  signal_count: number;
};

type FrictionData = {
  total_sessions: number;
  high_risk: number;
  medium_risk: number;
  low_risk: number;
  total_signals: number;
  sessions: FrictionSession[];
};

type Props = {
  data: FrictionData | null;
  loading: boolean;
  selected: FrictionSession | null;
  setSelected: (session: FrictionSession | null) => void;
  onRefresh: () => void;
};

function formatDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleString();
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function severityClass(level: string) {
  return `risk-pill risk-${level}`;
}

export default function FrictionPage({
  data,
  loading,
  selected,
  setSelected,
  onRefresh,
}: Props) {
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("all");
  const [sort, setSort] = useState("risk");

  const sessions = data?.sessions ?? [];

  const filteredSessions = useMemo(() => {
    let result = [...sessions];

    if (search.trim()) {
      const query = search.toLowerCase();

      result = result.filter(
        (session) =>
          session.session_id.toLowerCase().includes(query) ||
          session.pages.some((page) => page.toLowerCase().includes(query)) ||
          session.signals.some((signal) =>
            signal.type.toLowerCase().includes(query),
          ),
      );
    }

    if (severity !== "all") {
      result = result.filter((session) => session.risk_level === severity);
    }

    if (sort === "signals") {
      result.sort((a, b) => b.signal_count - a.signal_count);
    } else if (sort === "recent") {
      result.sort((a, b) => b.last_activity - a.last_activity);
    } else {
      result.sort((a, b) => b.risk_score - a.risk_score);
    }

    return result;
  }, [sessions, search, severity, sort]);

  if (selected) {
    return (
      <FrictionDetails session={selected} onBack={() => setSelected(null)} />
    );
  }

  return (
    <div className="friction-page">
      <small className="eyebrow">BEHAVIORAL INTELLIGENCE</small>

      <div className="friction-page-heading">
        <div>
          <h1>Friction Analysis</h1>
          <p className="muted">
            Identify interaction patterns that may indicate usability problems
            and investigate the evidence behind each signal.
          </p>
        </div>

        <button
          className="refresh-button"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "spin" : ""} />
          {loading ? "Analyzing..." : "Refresh analysis"}
        </button>
      </div>

      <div className="friction-notice">
        <BrainCircuit size={19} />
        <span>
          Experimental ML assessment. Scores are behavioral risk indicators, not
          proof of frustration or user intent. Validate findings with real user
          feedback.
        </span>
      </div>

      <div className="session-stats">
        <Stat
          icon={<Activity />}
          label="Analyzed sessions"
          value={data?.total_sessions ?? 0}
        />
        <Stat
          icon={<AlertTriangle />}
          label="High risk"
          value={data?.high_risk ?? 0}
        />
        <Stat
          icon={<Clock3 />}
          label="Medium risk"
          value={data?.medium_risk ?? 0}
        />
        <Stat
          icon={<ShieldCheck />}
          label="Low risk"
          value={data?.low_risk ?? 0}
        />
      </div>

      <article className="friction-summary">
        <div className="friction-summary-heading">
          <h3>Friction severity distribution</h3>
          <span>{data?.total_signals ?? 0} detected signals</span>
        </div>

        <Distribution
          label="High"
          count={data?.high_risk ?? 0}
          total={data?.total_sessions ?? 0}
          color="#ef6464"
        />

        <Distribution
          label="Medium"
          count={data?.medium_risk ?? 0}
          total={data?.total_sessions ?? 0}
          color="#eab95b"
        />

        <Distribution
          label="Low"
          count={data?.low_risk ?? 0}
          total={data?.total_sessions ?? 0}
          color="#55c99b"
        />
      </article>

      <div className="friction-toolbar">
        <div className="search-box">
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search session, page or signal..."
          />
        </div>

        <select
          value={severity}
          onChange={(event) => setSeverity(event.target.value)}
        >
          <option value="all">All severity levels</option>
          <option value="high">High risk</option>
          <option value="medium">Medium risk</option>
          <option value="low">Low risk</option>
        </select>

        <select value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="risk">Highest risk</option>
          <option value="signals">Most signals</option>
          <option value="recent">Most recent</option>
        </select>
      </div>

      <article className="friction-table-card">
        <div className="table-heading">
          <h3>Sessions requiring investigation</h3>
          <span>
            {loading ? "Loading..." : `${filteredSessions.length} results`}
          </span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>SESSION</th>
                <th>RISK SCORE</th>
                <th>SEVERITY</th>
                <th>SIGNALS</th>
                <th>DURATION</th>
                <th>LAST ACTIVITY</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {filteredSessions.map((session) => (
                <tr
                  key={session.session_id}
                  className="clickable-row"
                  onClick={() => setSelected(session)}
                >
                  <td className="session-id">
                    {session.session_id.slice(0, 17)}
                  </td>

                  <td>
                    <b>{session.risk_score.toFixed(1)} / 100</b>
                  </td>

                  <td>
                    <span className={severityClass(session.risk_level)}>
                      {session.risk_level.toUpperCase()}
                    </span>
                  </td>

                  <td>{session.signal_count}</td>

                  <td>{formatDuration(session.duration_seconds)}</td>

                  <td>{formatDate(session.last_activity)}</td>

                  <td>
                    <ChevronRight size={16} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && filteredSessions.length === 0 && (
          <div className="empty-state">
            <ShieldCheck size={32} />
            <h3>No matching sessions</h3>
            <p>
              No sessions match these filters. Try another severity level or
              generate more demo interactions.
            </p>
          </div>
        )}
      </article>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <article className="stat-card">
      <span>{icon}</span>
      <small>{label}</small>
      <strong>{value}</strong>
    </article>
  );
}

function Distribution({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  const percentage = total ? (count / total) * 100 : 0;

  return (
    <div className="distribution-row">
      <span>{label}</span>
      <div className="distribution-track">
        <div
          className="distribution-fill"
          style={{
            width: `${percentage}%`,
            background: color,
          }}
        />
      </div>
      <b>{count}</b>
    </div>
  );
}

function FrictionDetails({
  session,
  onBack,
}: {
  session: FrictionSession;
  onBack: () => void;
}) {
  return (
    <div className="friction-page">
      <button className="back-button" onClick={onBack}>
        <ArrowLeft size={16} />
        Back to friction analysis
      </button>

      <small className="eyebrow">SESSION INVESTIGATION</small>
      <h1>Friction evidence</h1>
      <p className="muted">{session.session_id}</p>

      <div className="session-stats">
        <Stat
          icon={<BrainCircuit />}
          label="Risk score"
          value={Math.round(session.risk_score)}
        />
        <Stat
          icon={<AlertTriangle />}
          label="Detected signals"
          value={session.signal_count}
        />
        <Stat
          icon={<MousePointerClick />}
          label="Recorded events"
          value={session.event_count}
        />
        <Stat
          icon={<Clock3 />}
          label="Duration (seconds)"
          value={session.duration_seconds}
        />
      </div>

      <article className="friction-detail-card">
        <div className="friction-detail-heading">
          <h3>Session risk assessment</h3>
          <span className={severityClass(session.risk_level)}>
            {session.risk_level.toUpperCase()}
          </span>
        </div>

        <div className="risk-meter">
          <div
            className="risk-meter-fill"
            style={{
              width: `${Math.min(100, Math.max(0, session.risk_score))}%`,
              background:
                session.risk_level === "high"
                  ? "#ef6464"
                  : session.risk_level === "medium"
                    ? "#eab95b"
                    : "#55c99b",
            }}
          />
        </div>

        <p className="muted">
          Risk score: {session.risk_score.toFixed(1)} out of 100. This is an
          experimental behavioral indicator.
        </p>

        <div className="page-tags">
          {session.pages.map((page) => (
            <span key={page}>{page}</span>
          ))}
        </div>

        <p className="muted">Started: {formatDate(session.first_activity)}</p>
        <p className="muted">
          Last activity: {formatDate(session.last_activity)}
        </p>
      </article>

      <article className="friction-detail-card">
        <h3>Detected signals and evidence</h3>

        {session.signals.length === 0 && (
          <div className="empty-state">
            <ShieldCheck size={30} />
            <h3>No strong friction signals</h3>
            <p>
              The current tracking data did not identify a strong interaction
              pattern for this session.
            </p>
          </div>
        )}

        {session.signals.map((signal, index) => (
          <div className="signal-detail" key={`${signal.type}-${index}`}>
            <div className="signal-detail-top">
              <div>
                <span
                  className="signal-indicator"
                  style={{
                    background:
                      signal.severity === "high"
                        ? "#ef6464"
                        : signal.severity === "medium"
                          ? "#eab95b"
                          : "#55c99b",
                  }}
                />
                <b>{signal.type}</b>
              </div>

              <span className={severityClass(signal.severity)}>
                {signal.severity.toUpperCase()}
              </span>
            </div>

            <p>{signal.description}</p>

            <small>
              Category: {signal.category} · Occurrences: {signal.count}
            </small>

            <div className="evidence-list">
              <b>RECORDED EVIDENCE</b>

              {signal.evidence.map((item, evidenceIndex) => (
                <div
                  className="evidence-row"
                  key={`${item.timestamp}-${evidenceIndex}`}
                >
                  <span>{item.event}</span>
                  <span>
                    {item.page}
                    {item.target ? ` · ${item.target}` : ""}
                  </span>
                  <small>{formatDate(item.timestamp)}</small>
                </div>
              ))}

              {signal.evidence.length === 0 && (
                <p className="muted">No event-level evidence available.</p>
              )}
            </div>
          </div>
        ))}
      </article>
    </div>
  );
}
