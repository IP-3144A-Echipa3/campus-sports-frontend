import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { AppShell, PageHeading } from "../components/AppShell";
import api from "../services/api";

interface UserSession {
  UtilizatorID?: number;
  id?: number;
  Nume?: string;
  Email?: string;
  TipUser?: string;
}

interface FacilityStat {
  terenId: number;
  numeTeren: string;
  sport: string;
  count: number;
}

interface PeakHourStat {
  oraInceput: string;
  count: number;
}

interface StatsData {
  totalBookings: number;
  activeBookings: number;
  canceledBookings: number;
  cancellationRate: number;
  bookingsByFacility: FacilityStat[];
  peakHours: PeakHourStat[];
}

interface AdminAnalyticsPageProps {
  currentUser: UserSession | null;
  onSignOut: () => void;
}

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function getCurrentWeekRange(): { start: string; end: string } {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    start: formatLocalDate(monday),
    end: formatLocalDate(sunday),
  };
}

export function AdminAnalyticsPage({
  currentUser,
  onSignOut,
}: AdminAnalyticsPageProps) {
  const navigate = useNavigate();
  const initialWeek = getCurrentWeekRange();

  const [stats, setStats] = useState<StatsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const [startDate, setStartDate] = useState(initialWeek.start);
  const [endDate, setEndDate] = useState(initialWeek.end);
  const [exportError, setExportError] = useState("");
  const [exportSuccess, setExportSuccess] = useState("");
  const [exportingFormat, setExportingFormat] = useState<"" | "csv" | "pdf">("");

  const isAdmin = currentUser?.TipUser === "Admin";

  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;

    async function loadStats() {
      try {
        const res = await api.get("/rezervari/stats");
        if (!cancelled) {
          setStats(res.data);
          setError("");
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(
            err?.response?.data?.error ||
              "Nu am putut încărca statisticile de utilizare."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadStats();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  function applyTodayPreset() {
    const today = formatLocalDate(new Date());
    setStartDate(today);
    setEndDate(today);
    setExportError("");
    setExportSuccess("");
  }

  function applyWeekPreset() {
    const week = getCurrentWeekRange();
    setStartDate(week.start);
    setEndDate(week.end);
    setExportError("");
    setExportSuccess("");
  }

  async function handleExport(format: "csv" | "pdf") {
    setExportError("");
    setExportSuccess("");

    if (startDate && endDate && startDate > endDate) {
      setExportError(
        "Data de început nu poate fi ulterioară datei de sfârșit."
      );
      return;
    }

    setExportingFormat(format);
    try {
      const res = await api.get("/rezervari/export", {
        params: {
          format,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        },
        responseType: "blob",
      });

      const blob = new Blob([res.data], {
        type: format === "csv" ? "text/csv;charset=utf-8;" : "application/pdf",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const filename = `rezervari_${startDate || "toate"}_${endDate || "toate"}.${format}`;
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setExportSuccess(`Raportul ${format.toUpperCase()} a fost descărcat.`);
    } catch (err: any) {
      let message = "Nu am putut genera fișierul de export.";
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.error) message = parsed.error;
        } catch {
          // fallback to default Romanian error
        }
      } else if (err?.response?.data?.error) {
        message = err.response.data.error;
      }
      setExportError(message);
    } finally {
      setExportingFormat("");
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
  }

  const maxFacilityCount = Math.max(
    1,
    ...(stats?.bookingsByFacility.map((f) => f.count) || [1])
  );
  const maxPeakCount = Math.max(
    1,
    ...(stats?.peakHours.map((h) => h.count) || [1])
  );

  return (
    <AppShell currentUser={currentUser} onSignOut={onSignOut}>
      <button
        className="cs-back-link"
        onClick={() => navigate("/")}
        type="button"
      >
        ‹ &nbsp;Înapoi la facilități
      </button>

      <div className="cs-page-title-row" style={{ marginTop: "10px" }}>
        <div>
          <PageHeading>Statistici utilizare &amp; Rapoarte</PageHeading>
          <p className="cs-page-subtitle">
            Monitorizează gradul de ocupare al terenurilor, orele de vârf și exportă rapoarte
          </p>
        </div>
      </div>

      {isLoading && (
        <p className="cs-message" role="status">
          Se încarcă statisticile...
        </p>
      )}
      {error && (
        <p className="cs-message cs-error" role="alert">
          {error}
        </p>
      )}

      {!isLoading && !error && stats && (
        <>
          <section className="cs-kpi-grid" aria-label="Indicatori cheie">
            <article className="cs-kpi-card">
              <span className="cs-kpi-label">Total rezervări</span>
              <strong className="cs-kpi-value">{stats.totalBookings}</strong>
            </article>
            <article className="cs-kpi-card">
              <span className="cs-kpi-label">Rezervări active</span>
              <strong className="cs-kpi-value is-success">
                {stats.activeBookings}
              </strong>
            </article>
            <article className="cs-kpi-card">
              <span className="cs-kpi-label">Rezervări anulate</span>
              <strong className="cs-kpi-value is-danger">
                {stats.canceledBookings}
              </strong>
            </article>
            <article className="cs-kpi-card">
              <span className="cs-kpi-label">Rata de anulare</span>
              <strong className="cs-kpi-value">
                {stats.cancellationRate}%
              </strong>
            </article>
          </section>

          <div className="cs-analytics-grid">
            <section className="cs-booking-summary cs-analytics-card">
              <h2 className="cs-summary-heading">Rezervări per teren</h2>
              {stats.bookingsByFacility.length === 0 ? (
                <p className="cs-empty-state" style={{ paddingLeft: 0 }}>
                  Nu există rezervări înregistrate.
                </p>
              ) : (
                <div className="cs-bar-list">
                  {stats.bookingsByFacility.map((item) => {
                    const widthPct = Math.round(
                      (item.count / maxFacilityCount) * 100
                    );
                    return (
                      <div className="cs-bar-row" key={item.terenId}>
                        <div className="cs-bar-meta">
                          <span>
                            <strong>{item.numeTeren}</strong> ({item.sport})
                          </span>
                          <span>{item.count} rezervări</span>
                        </div>
                        <div className="cs-bar-track">
                          <div
                            className="cs-bar-fill"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="cs-booking-summary cs-analytics-card">
              <h2 className="cs-summary-heading">Ore de vârf</h2>
              {stats.peakHours.length === 0 ? (
                <p className="cs-empty-state" style={{ paddingLeft: 0 }}>
                  Nu există suficiente date pentru orele de vârf.
                </p>
              ) : (
                <div className="cs-bar-list">
                  {stats.peakHours.map((slot) => {
                    const widthPct = Math.round(
                      (slot.count / maxPeakCount) * 100
                    );
                    return (
                      <div className="cs-bar-row" key={slot.oraInceput}>
                        <div className="cs-bar-meta">
                          <span>
                            <strong>{slot.oraInceput}</strong>
                          </span>
                          <span>{slot.count} rezervări active</span>
                        </div>
                        <div className="cs-bar-track">
                          <div
                            className="cs-bar-fill is-amber"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <section
        className="cs-booking-summary cs-export-panel"
        aria-label="Export rapoarte"
      >
        <div className="cs-export-header">
          <div>
            <h2 className="cs-summary-heading" style={{ marginBottom: "4px" }}>
              Export rapoarte rezervări
            </h2>
            <p className="cs-page-subtitle">
              Selectează intervalul calendaristic și descarcă raportul în format CSV sau PDF
            </p>
          </div>

          <div className="cs-export-presets">
            <button
              className="cs-button cs-button-small cs-button-secondary"
              onClick={applyTodayPreset}
              type="button"
            >
              Astăzi
            </button>
            <button
              className="cs-button cs-button-small cs-button-secondary"
              onClick={applyWeekPreset}
              type="button"
            >
              Săptămâna curentă
            </button>
          </div>
        </div>

        <form className="cs-export-controls" onSubmit={handleFormSubmit}>
          <div>
            <label className="cs-field-label" htmlFor="export-start-date">
              De la data
            </label>
            <input
              className="cs-input"
              id="export-start-date"
              onChange={(e) => setStartDate(e.target.value)}
              type="date"
              value={startDate}
            />
          </div>

          <div>
            <label className="cs-field-label" htmlFor="export-end-date">
              Până la data
            </label>
            <input
              className="cs-input"
              id="export-end-date"
              onChange={(e) => setEndDate(e.target.value)}
              type="date"
              value={endDate}
            />
          </div>

          <div className="cs-export-buttons">
            <button
              className="cs-button cs-button-primary"
              disabled={exportingFormat !== ""}
              onClick={() => handleExport("csv")}
              type="button"
            >
              {exportingFormat === "csv" ? "Se exportă..." : "Exportă CSV"}
            </button>
            <button
              className="cs-button cs-button-secondary"
              disabled={exportingFormat !== ""}
              onClick={() => handleExport("pdf")}
              type="button"
            >
              {exportingFormat === "pdf" ? "Se generează..." : "Exportă PDF"}
            </button>
          </div>
        </form>

        {exportError && (
          <p className="cs-form-error" role="alert" style={{ marginTop: "8px" }}>
            {exportError}
          </p>
        )}
        {exportSuccess && (
          <p className="cs-form-success" role="status" style={{ marginTop: "8px" }}>
            {exportSuccess}
          </p>
        )}
      </section>
    </AppShell>
  );
}
