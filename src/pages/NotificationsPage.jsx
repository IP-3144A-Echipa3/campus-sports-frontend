import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell, PageHeading } from "../components/AppShell";
import api from "../services/api";

function formatNotificationDate(isoStr) {
  const d = new Date(isoStr);
  return new Intl.DateTimeFormat("ro-RO", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function NotificationsPage({ currentUser, onSignOut }) {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadNotifications() {
      setIsLoading(true);
      setError("");
      try {
        const [rezRes, terenuriRes] = await Promise.all([
          api.get("/rezervari"),
          api.get("/terenuri"),
        ]);

        const terenMap = {};
        terenuriRes.data.forEach((t) => {
          terenMap[Number(t.TerenID)] = t;
        });

        const userId = Number(currentUser?.UtilizatorID || currentUser?.id);
        const isAdmin = currentUser?.TipUser === "Admin";

        const relevantBookings = rezRes.data.filter((r) =>
          isAdmin ? true : Number(r.UtilizatorID) === userId
        );

        const mapped = relevantBookings.map((r) => {
          const teren = terenMap[Number(r.TerenID)];
          const terenName = teren ? teren.Denumire : `Teren #${r.TerenID}`;
          const dateLabel = formatNotificationDate(r.OraStart);

          if (r.Status === "Anulata") {
            return {
              id: String(r.RezervareID),
              title: `Rezervare anulată — ${terenName}, ${dateLabel}`,
              timeLabel: "Anulată",
              tone: "muted",
              unread: false,
            };
          }

          if (r.Status === "In Asteptare") {
            return {
              id: String(r.RezervareID),
              title: `Înscris pe lista de așteptare — ${terenName}, ${dateLabel}`,
              timeLabel: "Listă așteptare",
              tone: "amber",
              unread: true,
            };
          }

          return {
            id: String(r.RezervareID),
            title: `Rezervare confirmată — ${terenName}, ${dateLabel}`,
            timeLabel: "Confirmată",
            tone: "green",
            unread: true,
          };
        });

        setNotifications(mapped.reverse());
      } catch (err) {
        console.error(err);
        setError("Nu am putut încărca notificările.");
      } finally {
        setIsLoading(false);
      }
    }

    loadNotifications();
  }, [currentUser]);

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <AppShell currentUser={currentUser} onSignOut={onSignOut}>
      <div className="cs-notifications-page-heading">
        <PageHeading>Notificări</PageHeading>
        {unreadCount > 0 && (
          <span className="cs-new-count">{unreadCount} noi</span>
        )}
      </div>

      <section
        className="cs-notifications-panel cs-notifications-page-panel"
        aria-label="Lista notificărilor"
      >
        {isLoading ? (
          <p className="cs-message" role="status">
            Se încarcă notificările...
          </p>
        ) : error ? (
          <p className="cs-message cs-error" role="alert">
            {error}
          </p>
        ) : notifications.length === 0 ? (
          <p className="cs-empty-state">Nu ai notificări noi.</p>
        ) : (
          <ul className="cs-notification-list">
            {notifications.map((notification) => (
              <li className="cs-notification-item" key={notification.id}>
                <span
                  className={`cs-notification-dot is-${notification.tone}`}
                  aria-hidden="true"
                />
                <button
                  className="cs-notification-button"
                  onClick={() => navigate("/rezervari")}
                  type="button"
                >
                  <span>{notification.title}</span>
                  <time>{notification.timeLabel}</time>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}