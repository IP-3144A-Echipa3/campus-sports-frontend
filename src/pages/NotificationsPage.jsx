import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell, PageHeading } from "../components/AppShell";
import api from "../services/api";

function formatNotificationDate(dateStr) {
  if (!dateStr) return "";
  const parsed = new Date(dateStr);
  if (isNaN(parsed)) return String(dateStr);
  return new Intl.DateTimeFormat("ro-RO", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function getToneByTip(tip, citita) {
  if (citita) return "muted";
  if (tip === "Promovare") return "amber";
  if (tip === "Confirmare") return "green";
  if (tip === "Anulare") return "muted";
  return "blue";
}

export function NotificationsPage({ currentUser, onSignOut }) {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState("");

  const userId = currentUser?.UtilizatorID || currentUser?.id;

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;

    async function loadNotifications() {
      try {
        const res = await api.get(`/notificari/user/${userId}`);
        if (!cancelled) {
          setNotifications(Array.isArray(res.data) ? res.data : []);
          setError("");
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError(
            err.response?.data?.error || "Nu am putut încărca notificările."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadNotifications();
    const intervalId = window.setInterval(loadNotifications, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [userId]);

  const unreadCount = notifications.filter((n) => !n.Citita).length;

  async function handleMarkAsRead(notificationId) {
    setError("");
    try {
      await api.put(`/notificari/${notificationId}/read`);
      setNotifications((prev) =>
        prev.map((item) =>
          item.NotificareID === notificationId
            ? { ...item, Citita: true }
            : item
        )
      );
      window.dispatchEvent(new CustomEvent("cs:notifications-updated"));
    } catch (err) {
      setError(
        err.response?.data?.error || "Nu am putut marca notificarea ca citită."
      );
    }
  }

  async function handleMarkAllAsRead() {
    if (!userId || unreadCount === 0) return;

    setIsUpdating(true);
    setError("");
    try {
      await api.put(`/notificari/user/${userId}/read-all`);
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, Citita: true }))
      );
      window.dispatchEvent(new CustomEvent("cs:notifications-updated"));
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "Nu am putut marca toate notificările ca citite."
      );
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <AppShell currentUser={currentUser} onSignOut={onSignOut}>
      <div className="cs-notifications-page-heading">
        <div className="cs-notifications-title-group">
          <PageHeading>Notificări</PageHeading>
          {unreadCount > 0 && (
            <span className="cs-new-count">{unreadCount} necitite</span>
          )}
        </div>

        {unreadCount > 0 && (
          <button
            className="cs-button cs-button-small cs-button-secondary"
            disabled={isUpdating}
            onClick={handleMarkAllAsRead}
            type="button"
          >
            {isUpdating ? "Se actualizează..." : "Marchează toate ca citite"}
          </button>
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
        ) : error && notifications.length === 0 ? (
          <p className="cs-message cs-error" role="alert">
            {error}
          </p>
        ) : notifications.length === 0 ? (
          <p className="cs-empty-state">Nu ai notificări noi.</p>
        ) : (
          <>
            {error && (
              <p className="cs-error cs-action-error" role="alert">
                {error}
              </p>
            )}
            <ul className="cs-notification-list">
              {notifications.map((notification) => {
                const isRead = Boolean(notification.Citita);
                const tone = getToneByTip(notification.Tip, isRead);
                return (
                  <li
                    className={`cs-notification-item cs-notification-row ${
                      isRead ? "is-read" : "is-unread"
                    }`}
                    key={notification.NotificareID}
                  >
                    <span
                      className={`cs-notification-dot is-${tone}`}
                      aria-hidden="true"
                    />
                    <button
                      className="cs-notification-button cs-notification-content"
                      onClick={() => navigate("/rezervari")}
                      type="button"
                    >
                      <span>{notification.Mesaj}</span>
                      <time>
                        {formatNotificationDate(notification.DataCreare)}
                      </time>
                    </button>

                    {!isRead && (
                      <button
                        className="cs-button cs-button-small cs-button-secondary cs-mark-read-btn"
                        onClick={() => handleMarkAsRead(notification.NotificareID)}
                        type="button"
                      >
                        Marchează ca citită
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </AppShell>
  );
}
