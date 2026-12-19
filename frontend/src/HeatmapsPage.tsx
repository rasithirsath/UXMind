import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Flame,
  MousePointer2,
  RefreshCw,
  ExternalLink,
  Info,
} from "lucide-react";

const API = "http://127.0.0.1:8000";

type FilterPage = {
  page_path: string;
  clicks: number;
};

type FilterSession = {
  session_id: string;
  clicks: number;
};

type ClickPoint = {
  id: number;
  session_id: string;
  page_url: string;
  page_path: string;
  x: number;
  y: number;
  viewport_width: number;
  viewport_height: number;
  element_tag: string | null;
  element_text: string | null;
  created_at: string;
};

type FilterResponse = {
  pages: FilterPage[];
  sessions: FilterSession[];
};

type HeatmapResponse = {
  total_clicks: number;
  clicks: ClickPoint[];
};

const DEMO_URL = "http://127.0.0.1:5500";

export default function HeatmapsPage() {
  const [filters, setFilters] = useState<FilterResponse>({
    pages: [],
    sessions: [],
  });

  const [clicks, setClicks] = useState<ClickPoint[]>([]);
  const [selectedPage, setSelectedPage] = useState("all");
  const [selectedSession, setSelectedSession] = useState("all");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showMarkers, setShowMarkers] = useState(true);
  const [showHeat, setShowHeat] = useState(true);

  const loadFilters = useCallback(async () => {
    const response = await fetch(`${API}/api/heatmaps/filters`);

    if (!response.ok) {
      throw new Error("Could not load heatmap filters.");
    }

    const data: FilterResponse = await response.json();
    setFilters(data);
  }, []);

  const loadHeatmap = useCallback(async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams({
        page: selectedPage,
        session: selectedSession,
      });

      const response = await fetch(
        `${API}/api/heatmaps/data?${params.toString()}`,
      );

      if (!response.ok) {
        throw new Error("Could not load click heatmap data.");
      }

      const data: HeatmapResponse = await response.json();

      setClicks(data.clicks || []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load heatmap data.",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedPage, selectedSession]);

  const refresh = useCallback(async () => {
    try {
      await loadFilters();
      await loadHeatmap();
    } catch {
      setError(
        "Cannot connect to the heatmap API. Check that FastAPI is running.",
      );
      setLoading(false);
    }
  }, [loadFilters, loadHeatmap]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Reload data when a filter changes.
  useEffect(() => {
    loadHeatmap();
  }, [loadHeatmap]);

  // Automatically refresh while this page is open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      loadFilters().catch(() => {});
      loadHeatmap();
    }, 10000);

    return () => window.clearInterval(timer);
  }, [loadFilters, loadHeatmap]);

  const heatIntensity = useMemo(() => {
    return clicks.length;
  }, [clicks]);

  const previewUrl =
    selectedPage === "all" ? DEMO_URL : `${DEMO_URL}${selectedPage}`;

  const heatColor = (density: number) => {
    if (density >= 10) return "rgba(239, 35, 55, 0.72)";
    if (density >= 7) return "rgba(255, 110, 35, 0.65)";
    if (density >= 5) return "rgba(245, 195, 45, 0.58)";
    if (density >= 3) return "rgba(55, 195, 120, 0.52)";
    if (density >= 2) return "rgba(20, 185, 220, 0.46)";
    return "rgba(48, 105, 245, 0.38)";
  };

  const getLocalDensity = (point: ClickPoint) => {
    return clicks.filter((other) => {
      const dx = point.x - other.x;
      const dy = point.y - other.y;

      return Math.sqrt(dx * dx + dy * dy) <= 0.08;
    }).length;
  };

  return (
    <div className="heatmap-page">
      <div className="heatmap-heading">
        <div>
          <small className="eyebrow">EXPERIENCE INTELLIGENCE</small>

          <h1>Click Heatmaps</h1>

          <p className="muted">
            Discover where visitors interact most with your website.
          </p>
        </div>

        <button className="refresh-button" onClick={refresh} disabled={loading}>
          <RefreshCw size={15} />
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && <div className="heatmap-error">{error}</div>}

      <div className="heatmap-metrics">
        <div className="heatmap-metric">
          <span>
            <MousePointer2 size={18} />
          </span>
          <small>Total clicks</small>
          <strong>{clicks.length}</strong>
        </div>

        <div className="heatmap-metric">
          <span>
            <Activity size={18} />
          </span>
          <small>Pages available</small>
          <strong>{filters.pages.length}</strong>
        </div>

        <div className="heatmap-metric">
          <span>
            <Flame size={18} />
          </span>
          <small>Sessions available</small>
          <strong>{filters.sessions.length}</strong>
        </div>
      </div>

      <div className="heatmap-filters">
        <label>
          <span>Page</span>

          <select
            value={selectedPage}
            onChange={(event) => setSelectedPage(event.target.value)}
          >
            <option value="all">All pages</option>

            {filters.pages.map((item) => (
              <option value={item.page_path} key={item.page_path}>
                {item.page_path} ({item.clicks} clicks)
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Session</span>

          <select
            value={selectedSession}
            onChange={(event) => setSelectedSession(event.target.value)}
          >
            <option value="all">All sessions</option>

            {filters.sessions.map((item) => (
              <option value={item.session_id} key={item.session_id}>
                {item.session_id.slice(0, 22)} ({item.clicks})
              </option>
            ))}
          </select>
        </label>

        <label className="heatmap-toggle">
          <input
            type="checkbox"
            checked={showHeat}
            onChange={(event) => setShowHeat(event.target.checked)}
          />
          Heat layer
        </label>

        <label className="heatmap-toggle">
          <input
            type="checkbox"
            checked={showMarkers}
            onChange={(event) => setShowMarkers(event.target.checked)}
          />
          Click markers
        </label>
      </div>

      <div className="heatmap-preview-card">
        <div className="heatmap-preview-header">
          <div>
            <h3>Website preview</h3>
            <p>
              {selectedPage === "all" ? "Demo Store — home page" : selectedPage}
            </p>
          </div>

          <a href={previewUrl} target="_blank" rel="noreferrer">
            Open website <ExternalLink size={14} />
          </a>
        </div>

        <div className="heatmap-legend">
          <span>Click concentration</span>

          <div className="heatmap-gradient" />

          <div className="heatmap-legend-labels">
            <small>Low</small>
            <small>Medium</small>
            <small>High</small>
          </div>
        </div>

        <div className="heatmap-viewport">
          <iframe
            key={previewUrl}
            src={previewUrl}
            title="Demo Store heatmap preview"
            className="heatmap-iframe"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />

          <div className="heatmap-overlay">
            {showHeat &&
              clicks.map((click) => {
                const density = getLocalDensity(click);

                return (
                  <div
                    key={`heat-${click.id}`}
                    className="heat-spot"
                    style={{
                      left: `${click.x * 100}%`,
                      top: `${click.y * 100}%`,
                      background: `radial-gradient(
              circle,
              ${heatColor(density)} 0%,
              transparent 72%
            )`,
                    }}
                    title={`${density} nearby clicks`}
                  />
                );
              })}

            {showMarkers &&
              clicks.map((click) => (
                <div
                  key={`marker-${click.id}`}
                  className="heat-click-marker"
                  style={{
                    left: `${click.x * 100}%`,
                    top: `${click.y * 100}%`,
                  }}
                  title={`${click.element_tag || "Element"}: ${
                    click.element_text || "Click"
                  }`}
                >
                  <span />
                </div>
              ))}
          </div>
        </div>

        <div className="heatmap-preview-footer">
          <span>{clicks.length} recorded clicks</span>

          <span>{loading ? "Updating..." : "Data loaded"}</span>
        </div>
      </div>

      <div className="heatmap-information">
        <Info size={17} />

        <p>
          Click positions are normalized to the visitor's browser viewport. The
          preview is most accurate when the Demo Store is displayed at the same
          viewport dimensions used to record the clicks. Older events without
          coordinates are not shown.
        </p>
      </div>

      {clicks.length === 0 && (
        <div className="heatmap-empty">
          <Flame size={30} />

          <h3>No click data available</h3>

          <p>
            Open the Demo Store, click some products or buttons, and return here
            to view the heatmap.
          </p>

          <a href={DEMO_URL} target="_blank" rel="noreferrer">
            Open Demo Store <ExternalLink size={14} />
          </a>
        </div>
      )}
    </div>
  );
}
