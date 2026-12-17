import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AppShell,
  BookingDetails,
  FacilityStatus,
  PageHeading,
} from "../components/AppShell";
import api from "../services/api";

function toLocalDateStr(dateInput) {
  const d = new Date(dateInput);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function extractDateStr(val) {
  return String(val || "").slice(0, 10);
}

function extractHour(val) {
  const match = String(val || "").match(/[T ](\d{2}):/);
  return match ? parseInt(match[1], 10) : new Date(val).getHours();
}

function localToday() {
  return toLocalDateStr(new Date());
}

function addDays(dateStr, days) {
  const next = new Date(`${dateStr}T12:00:00`);
  next.setDate(next.getDate() + days);
  return toLocalDateStr(next);
}

function formatDate(dateStr) {
  return new Intl.DateTimeFormat("ro-RO", {
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(new Date(`${dateStr}T12:00:00`));
}

function endTime(timeStr) {
  const nextHour = (Number(timeStr.slice(0, 2)) + 1) % 24;
  return `${String(nextHour).padStart(2, "0")}:00`;
}

export function BookingPage({ currentUser, onSignOut }) {
  const { id, terenId } = useParams();
  const activeId = id || terenId;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialDate = searchParams.get("date") || localToday();
  const [date, setDate] = useState(initialDate);
  const [teren, setTeren] = useState(null);
  const [rezervari, setRezervari] = useState([]);
  const [myWaitlist, setMyWaitlist] = useState([]);
  const [maintenanceBlocks, setMaintenanceBlocks] = useState([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [waitlistSuccess, setWaitlistSuccess] = useState("");

  async function loadFacilityAndBookings() {
    if (!activeId) {
      setError("Terenul solicitat nu a fost găsit.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      const userId = currentUser?.UtilizatorID || currentUser?.id;
      const requests = [
        api.get(`/terenuri/${activeId}`),
        api.get("/rezervari"),
        api.get(`/terenuri/${activeId}/maintenance`).catch(() => ({ data: [] })),
      ];
      if (userId && localStorage.getItem("token")) {
        requests.push(api.get(`/waitlist/user/${userId}`).catch(() => ({ data: [] })));
      }
      const [terenRes, rezRes, maintenanceRes, waitlistRes] = await Promise.all(requests);
      setTeren(terenRes.data);
      setRezervari(rezRes.data);
      setMaintenanceBlocks(
        Array.isArray(maintenanceRes?.data) ? maintenanceRes.data : []
      );
      if (waitlistRes && Array.isArray(waitlistRes.data)) {
        setMyWaitlist(waitlistRes.data);
      }
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.error || "Terenul solicitat nu a fost găsit."
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadFacilityAndBookings();
  }, [activeId]);

  const slots = useMemo(() => {
    if (!teren) return [];
    const startHour = parseInt((teren.OraDeschidere || "08:00:00").slice(0, 2), 10);
    const rawEndHour = parseInt((teren.OraInchidere || "22:00:00").slice(0, 2), 10);
    const endHour = rawEndHour === 0 ? 24 : rawEndHour;

    const now = new Date();
    const isToday = date === toLocalDateStr(now);
    const currentHour = now.getHours();

    const dayBookings = rezervari.filter(
      (r) =>
        Number(r.TerenID ?? r.terenid) === Number(teren.TerenID ?? teren.terenid) &&
        (r.Status ?? r.status) !== "Anulata" &&
        extractDateStr(r.OraStart ?? r.orastart) === date
    );

    const list = [];
    for (let h = startHour; h < endHour; h++) {
      const timeLabel = `${String(h).padStart(2, "0")}:00`;

      // Past hours today are unavailable (grey Ocupat)
      if (isToday && h <= currentHour) {
        list.push({ time: timeLabel, status: "busy", isPast: true });
        continue;
      }
      const overlapping = dayBookings.filter((b) => {
        const bStart = extractHour(b.OraStart ?? b.orastart);
        const bEnd = extractHour(b.OraFinal ?? b.orafinal);
        return h >= bStart && h < Math.max(bStart + 1, bEnd);
      });

      const hasConfirmed = overlapping.some(
        (b) => (b.Status ?? b.status) === "Confirmata"
      );
      const bookedByMe = overlapping.some(
        (b) =>
          (b.Status ?? b.status) === "Confirmata" &&
          Number(b.UtilizatorID ?? b.utilizatorid) ===
            Number(currentUser?.UtilizatorID || currentUser?.id)
      );
      const waitlistCount = overlapping.filter(
        (b) => (b.Status ?? b.status) === "In Asteptare"
      ).length;

      // Once a slot has a confirmed booking, mark it occupied / eligible for waitlist
      let status = "available";
      if (hasConfirmed) {
        status = waitlistCount >= 3 ? "busy" : "waiting";
      }

      list.push({ time: timeLabel, status, isPast: false, bookedByMe });
    }
    return list;
  }, [teren, rezervari, date, currentUser]);

  useEffect(() => {
    const firstAvailable =
      slots.find((s) => !s.isPast && s.status === "available") ||
      slots.find((s) => !s.isPast);
    setSelectedTime(firstAvailable ? firstAvailable.time : "");
  }, [slots]);

  const selectedSlot = slots.find((s) => s.time === selectedTime);
  const isSlotOccupied =
    selectedSlot?.status === "busy" || selectedSlot?.status === "waiting";
  const activeMaintenanceBlock = maintenanceBlocks.find(
    (block) => String(block.DataBlocaj || "").slice(0, 10) === date
  );

  const activeWaitlistEntry = myWaitlist.find(
    (entry) =>
      Number(entry.TerenID) === Number(teren?.TerenID) &&
      entry.DataRezervare === date &&
      entry.OraInceput === selectedTime &&
      entry.Status === "InAsteptare"
  );

  async function handleSubmitBooking(requestedStatus) {
    if (
      !teren ||
      !selectedTime ||
      !currentUser ||
      selectedSlot?.isPast ||
      activeMaintenanceBlock
    ) {
      return;
    }

    setIsSubmitting(true);
    setError("");
    setWaitlistSuccess("");

    try {
      // Send plain local wall-clock strings so no UTC conversion happens
      const OraStart = `${date} ${selectedTime}:00`;
      const OraFinal = `${date} ${endTime(selectedTime)}:00`;

      const res = await api.post("/rezervari", {
        UtilizatorID: Number(currentUser.UtilizatorID || currentUser.id),
        TerenID: Number(teren.TerenID),
        OraStart,
        OraFinal,
        Status: requestedStatus,
      });

      window.dispatchEvent(new CustomEvent("cs:notifications-updated"));

      navigate("/confirmare", {
        state: {
          booking: {
            id: String(res.data.RezervareID),
            facilityId: String(teren.TerenID),
            facilityName: teren.Denumire,
            location: `${teren.Sport} · ${Number(teren.TarifOrar).toFixed(2)} RON/oră`,
            date,
            time: selectedTime,
            status: requestedStatus === "In Asteptare" ? "waiting" : "confirmed",
          },
        },
      });
    } catch (err) {
      setError(
        err.response?.data?.error || "Nu am putut salva rezervarea."
      );
      await loadFacilityAndBookings();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleJoinWaitlist() {
    if (
      !teren ||
      !selectedTime ||
      !currentUser ||
      selectedSlot?.isPast ||
      activeMaintenanceBlock
    ) {
      return;
    }

    setIsSubmitting(true);
    setError("");
    setWaitlistSuccess("");

    try {
      const res = await api.post("/waitlist", {
        TerenID: Number(teren.TerenID),
        DataRezervare: date,
        OraInceput: selectedTime,
        OraSfarsit: endTime(selectedTime),
      });
      setMyWaitlist((prev) => [res.data, ...prev]);
      setWaitlistSuccess(
        "Ai fost adăugat pe lista de așteptare. Te vom notifica automat dacă locul se eliberează."
      );
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "Nu am putut înregistra înscrierea pe lista de așteptare."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleLeaveWaitlist() {
    if (!activeWaitlistEntry) return;

    setIsSubmitting(true);
    setError("");
    setWaitlistSuccess("");

    try {
      await api.delete(`/waitlist/${activeWaitlistEntry.AsteptareID}`);
      setMyWaitlist((prev) =>
        prev.filter((item) => item.AsteptareID !== activeWaitlistEntry.AsteptareID)
      );
      setWaitlistSuccess("Ai părăsit lista de așteptare pentru acest interval.");
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "Nu am putut anula înscrierea pe lista de așteptare."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <AppShell currentUser={currentUser} onSignOut={onSignOut}>
        <p className="cs-message">Se încarcă detaliile terenului...</p>
      </AppShell>
    );
  }

  if (!teren) {
    return (
      <AppShell currentUser={currentUser} onSignOut={onSignOut}>
        <button className="cs-back-link" onClick={() => navigate("/")} type="button">
          ‹ &nbsp;Înapoi la facilități
        </button>
        <p className="cs-message cs-error">{error || "Terenul solicitat nu a fost găsit."}</p>
      </AppShell>
    );
  }

  const facilityStatus =
    !teren.Disponibil || activeMaintenanceBlock
      ? "maintenance"
      : slots.some((s) => s.status === "available")
        ? "available"
        : "busy";

  return (
    <AppShell currentUser={currentUser} onSignOut={onSignOut}>
      <button className="cs-back-link" onClick={() => navigate("/")} type="button">
        ‹ &nbsp;Înapoi la facilități
      </button>

      <div className="cs-booking-facility">
        <div className="cs-facility-thumbnail" aria-hidden="true" />
        <div className="cs-booking-facility-copy">
          <PageHeading>{teren.Denumire}</PageHeading>
          <p className="cs-page-subtitle">
            {teren.Sport} · {Number(teren.TarifOrar).toFixed(2)} RON / oră
          </p>
        </div>
        <FacilityStatus status={facilityStatus} />
      </div>

      <div className="cs-booking-layout">
        <section className="cs-slot-section">
          <div className="cs-date-picker" aria-label="Alege data">
            {Array.from({ length: 7 }, (_, index) => addDays(localToday(), index)).map(
              (day) => (
                <button
                  aria-pressed={date === day}
                  className={`cs-date-option ${date === day ? "is-selected" : ""}`}
                  key={day}
                  onClick={() => {
                    setDate(day);
                    setError("");
                    setWaitlistSuccess("");
                  }}
                  type="button"
                >
                  <span>
                    {new Intl.DateTimeFormat("ro-RO", { weekday: "short" }).format(
                      new Date(`${day}T12:00:00`)
                    )}
                  </span>
                  <strong>{Number(day.slice(-2))}</strong>
                </button>
              )
            )}
          </div>

          <div className="cs-slot-legend">
            <span><i className="cs-legend-box" />Disponibil</span>
            <span><i className="cs-legend-box is-busy" />Ocupat</span>
            <span><i className="cs-legend-box is-waiting" />Listă așteptare</span>
            <span><i className="cs-legend-box is-selected" />Selectat</span>
          </div>

          <h2 className="cs-section-heading">
            Sloturi — {formatDate(date)}
          </h2>

          {activeMaintenanceBlock && (
            <div className="cs-maintenance-banner" role="alert">
              <strong>Teren în mentenanță în această dată.</strong>{" "}
              <span>
                Motiv: {activeMaintenanceBlock.Motiv || "Mentenanță suprafață"}.
                Rezervările sunt dezactivate pentru data selectată.
              </span>
            </div>
          )}

          <div className="cs-slot-grid">
            {slots.map((slot) => {
              const selected = slot.time === selectedTime;
              const isDisabled =
                slot.isPast || !teren.Disponibil || Boolean(activeMaintenanceBlock);

              return (
                <button
                  aria-pressed={selected}
                  className={`cs-slot ${selected
                    ? "is-selected"
                    : slot.status === "waiting"
                      ? "is-waiting"
                      : slot.status === "busy"
                        ? "is-busy"
                        : ""
                    }`}
                  disabled={isDisabled}
                  key={slot.time}
                  onClick={() => {
                    setSelectedTime(slot.time);
                    setError("");
                    setWaitlistSuccess("");
                  }}
                  type="button"
                >
                  <strong>{slot.time}</strong>
                  <span>
                    {selected
                      ? "Selectat"
                      : slot.status === "waiting"
                        ? "Listă așteptare"
                        : slot.status === "busy"
                          ? "Ocupat"
                          : "Liber"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <aside className="cs-booking-summary">
          <h2 className="cs-summary-heading">Rezumat rezervare</h2>
          <BookingDetails
            rows={[
              ["Facilitate", teren.Denumire],
              ["Sport", teren.Sport],
              ["Data", formatDate(date)],
              ["Interval", selectedTime ? `${selectedTime} – ${endTime(selectedTime)}` : "—"],
              [
                "Status slot",
                !selectedSlot
                  ? "—"
                  : isSlotOccupied
                    ? "Ocupat (poți intra pe listă)"
                    : "Disponibil",
              ],
              ["Tarif", `${Number(teren.TarifOrar).toFixed(2)} RON`],
            ]}
          />

          <p className="cs-booking-rule">
            Dacă intervalul este ocupat, poți intra pe lista de așteptare și vei fi confirmat automat dacă rezervarea existentă se anulează.
          </p>

          {error && (
            <p className="cs-error cs-action-error" role="alert">
              {error}
            </p>
          )}

          {waitlistSuccess && (
            <p className="cs-form-success" role="status">
              {waitlistSuccess}
            </p>
          )}

          {!isSlotOccupied ? (
            <button
              className="cs-button cs-button-primary cs-full-width"
              disabled={
                isSubmitting ||
                !selectedTime ||
                !teren.Disponibil ||
                Boolean(activeMaintenanceBlock) ||
                selectedSlot?.isPast
              }
              onClick={() => handleSubmitBooking("Confirmata")}
              type="button"
            >
              {isSubmitting ? "Se rezervă..." : "Confirmă rezervarea"}
            </button>
          ) : selectedSlot?.bookedByMe ? (
            <p className="cs-booking-rule" style={{ marginBottom: 0 }}>
              Acest interval este deja rezervat de tine. Îl poți gestiona din{" "}
              <strong>Rezervările mele</strong>.
            </p>
          ) : (
            <>
              <button
                className="cs-button cs-button-secondary cs-full-width"
                disabled={
                  isSubmitting ||
                  !selectedTime ||
                  !teren.Disponibil ||
                  Boolean(activeMaintenanceBlock) ||
                  selectedSlot?.isPast
                }
                onClick={handleJoinWaitlist}
                type="button"
              >
                {isSubmitting ? "Se adaugă..." : "Intră pe lista de așteptare"}
              </button>

              {activeWaitlistEntry && (
                <button
                  className="cs-button cs-button-secondary cs-full-width cs-waitlist-button"
                  disabled={isSubmitting}
                  onClick={handleLeaveWaitlist}
                  type="button"
                >
                  Renunță la lista de așteptare
                </button>
              )}
            </>
          )}
        </aside>
      </div>
    </AppShell>
  );
}