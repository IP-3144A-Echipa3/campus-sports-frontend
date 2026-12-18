import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AppShell,
  BookingDetails,
  FacilityStatus,
  PageHeading,
} from "../components/AppShell";
import api, { resolveFacilityImageUrl } from "../services/api";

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

function getBookingHourRange(booking) {
  const startStr = String(booking.OraStart ?? booking.orastart ?? "");
  const endStr = String(booking.OraFinal ?? booking.orafinal ?? "");
  const bStart = extractHour(startStr);
  let bEnd = extractHour(endStr);
  const startDate = extractDateStr(startStr);
  const endDate = extractDateStr(endStr);

  if (endDate && startDate && endDate > startDate) {
    bEnd = 24;
  } else if (bEnd <= bStart) {
    bEnd = bStart + 1;
  }

  return { bStart, bEnd };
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

function formatHour(hour) {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function BookingPage({ currentUser, onSignOut }) {
  const { id, terenId } = useParams();
  const activeId = id || terenId;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const needsAutoSelectRef = useRef(true);

  const initialDate = searchParams.get("date") || localToday();
  const [date, setDate] = useState(initialDate);
  const [teren, setTeren] = useState(null);
  const [rezervari, setRezervari] = useState([]);
  const [myWaitlist, setMyWaitlist] = useState([]);
  const [maintenanceBlocks, setMaintenanceBlocks] = useState([]);
  const [selectedHours, setSelectedHours] = useState([]);
  const [showCustomInterval, setShowCustomInterval] = useState(false);
  const [rangeHint, setRangeHint] = useState("");
  const [thumbBroken, setThumbBroken] = useState(false);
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
      setThumbBroken(false);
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
    needsAutoSelectRef.current = true;
    setSelectedHours([]);
    setRangeHint("");
    loadFacilityAndBookings();
  }, [activeId]);

  const maxOre = Math.max(1, Number(teren?.MaxOreConsecutive) || 2);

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
      const timeLabel = formatHour(h);

      if (isToday && h <= currentHour) {
        list.push({ hour: h, time: timeLabel, status: "busy", isPast: true, bookedByMe: false });
        continue;
      }

      const overlapping = dayBookings.filter((b) => {
        const { bStart, bEnd } = getBookingHourRange(b);
        return h >= bStart && h < bEnd;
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

      let status = "available";
      if (hasConfirmed) {
        status = waitlistCount >= 3 ? "busy" : "waiting";
      }

      list.push({ hour: h, time: timeLabel, status, isPast: false, bookedByMe });
    }
    return list;
  }, [teren, rezervari, date, currentUser]);

  const slotMap = useMemo(() => {
    const map = new Map();
    slots.forEach((s) => map.set(s.hour, s));
    return map;
  }, [slots]);

  useEffect(() => {
    if (!slots.length || !needsAutoSelectRef.current) return;
    needsAutoSelectRef.current = false;
    const firstAvailable =
      slots.find((s) => !s.isPast && s.status === "available") ||
      slots.find((s) => !s.isPast);
    setSelectedHours(firstAvailable ? [firstAvailable.hour] : []);
  }, [slots]);

  const sortedHours = useMemo(
    () => [...selectedHours].sort((a, b) => a - b),
    [selectedHours]
  );

  const selectionStartHour = sortedHours.length > 0 ? sortedHours[0] : null;
  const selectionEndHour =
    sortedHours.length > 0 ? sortedHours[sortedHours.length - 1] + 1 : null;
  const selectedCount = sortedHours.length;
  const selectedTime =
    selectionStartHour !== null ? formatHour(selectionStartHour) : "";

  const isSelectionContiguous =
    selectedCount > 0 &&
    sortedHours[sortedHours.length - 1] - sortedHours[0] + 1 === selectedCount;

  const isSelectionAvailable =
    selectedCount > 0 &&
    isSelectionContiguous &&
    selectedCount <= maxOre &&
    sortedHours.every((h) => {
      const s = slotMap.get(h);
      return s && !s.isPast && s.status === "available";
    });

  const selectedSlot =
    selectionStartHour !== null ? slotMap.get(selectionStartHour) : null;

  const isSlotOccupied =
    selectedCount === 1 &&
    (selectedSlot?.status === "busy" || selectedSlot?.status === "waiting");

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

  const availableStartSlots = useMemo(
    () => slots.filter((s) => !s.isPast && s.status === "available"),
    [slots]
  );

  function getValidEndHours(startH) {
    if (startH === null || Number.isNaN(startH)) return [];
    const options = [];
    for (let offset = 0; offset < maxOre; offset++) {
      const h = startH + offset;
      const s = slotMap.get(h);
      if (!s || s.isPast || s.status !== "available") break;
      options.push(h + 1);
    }
    return options;
  }

  const customStartHour = isSelectionAvailable
    ? selectionStartHour
    : availableStartSlots[0]?.hour ?? null;

  const validEndHours = useMemo(
    () => getValidEndHours(customStartHour),
    [customStartHour, slotMap, maxOre]
  );

  const customEndHour =
    isSelectionAvailable && validEndHours.includes(selectionEndHour)
      ? selectionEndHour
      : validEndHours[0] ?? null;

  function handleSlotClick(slot) {
    setError("");
    setWaitlistSuccess("");
    setRangeHint("");

    if (slot.status !== "available") {
      setSelectedHours([slot.hour]);
      return;
    }

    const currentAllAvailable =
      sortedHours.length > 0 &&
      sortedHours.every((h) => slotMap.get(h)?.status === "available");

    if (!currentAllAvailable) {
      setSelectedHours([slot.hour]);
      return;
    }

    const minH = sortedHours[0];
    const maxH = sortedHours[sortedHours.length - 1];

    if (sortedHours.includes(slot.hour)) {
      if (sortedHours.length === 1) {
        return;
      }
      if (slot.hour === minH) {
        setSelectedHours(sortedHours.slice(1));
      } else if (slot.hour === maxH) {
        setSelectedHours(sortedHours.slice(0, -1));
      } else {
        setSelectedHours([slot.hour]);
      }
      return;
    }

    // Adjacent click extends consecutive range up to maxOre
    if (slot.hour === minH - 1 || slot.hour === maxH + 1) {
      if (sortedHours.length + 1 > maxOre) {
        setRangeHint(
          `Poți selecta maxim ${maxOre} ore consecutive pentru acest teren.`
        );
        return;
      }
      setSelectedHours([...sortedHours, slot.hour].sort((a, b) => a - b));
      return;
    }

    // Check if an occupied slot sits between current selection and clicked slot
    const spanStart = Math.min(minH, slot.hour);
    const spanEnd = Math.max(maxH, slot.hour);
    let hasOccupiedBetween = false;
    for (let h = spanStart; h <= spanEnd; h++) {
      const s = slotMap.get(h);
      if (!s || s.isPast || s.status !== "available") {
        hasOccupiedBetween = true;
        break;
      }
    }

    setSelectedHours([slot.hour]);
    if (hasOccupiedBetween) {
      setRangeHint(
        "Intervalul nu poate traversa sloturi ocupate. Selecția a fost resetată la noul slot."
      );
    }
  }

  function handleCustomStartChange(e) {
    const newStart = Number(e.target.value);
    setError("");
    setRangeHint("");
    setWaitlistSuccess("");

    const ends = getValidEndHours(newStart);
    if (ends.length === 0) return;

    const desiredEnd =
      isSelectionAvailable && ends.includes(selectionEndHour)
        ? selectionEndHour
        : ends[0];
    const nextHours = [];
    for (let h = newStart; h < desiredEnd; h++) {
      nextHours.push(h);
    }
    setSelectedHours(nextHours);
  }

  function handleCustomEndChange(e) {
    const newEnd = Number(e.target.value);
    setError("");
    setRangeHint("");
    setWaitlistSuccess("");

    if (customStartHour === null || newEnd <= customStartHour) return;
    if (newEnd - customStartHour > maxOre) {
      setRangeHint(
        `Poți selecta maxim ${maxOre} ore consecutive pentru acest teren.`
      );
      return;
    }

    const nextHours = [];
    for (let h = customStartHour; h < newEnd; h++) {
      const s = slotMap.get(h);
      if (!s || s.isPast || s.status !== "available") {
        setRangeHint(
          "Intervalul selectat conține ore ocupate. Alege un interval complet liber."
        );
        return;
      }
      nextHours.push(h);
    }
    setSelectedHours(nextHours);
  }

  async function handleSubmitBooking(requestedStatus) {
    if (
      !teren ||
      !currentUser ||
      selectedCount === 0 ||
      activeMaintenanceBlock
    ) {
      return;
    }

    if (requestedStatus === "Confirmata") {
      if (!isSelectionAvailable) {
        setError(
          selectedCount > maxOre
            ? `Poți selecta maxim ${maxOre} ore consecutive pentru acest teren.`
            : "Selectează un interval valid format din sloturi consecutive libere."
        );
        return;
      }
    }

    setIsSubmitting(true);
    setError("");
    setRangeHint("");
    setWaitlistSuccess("");

    try {
      const startLabel = formatHour(selectionStartHour);
      const endLabel = formatHour(selectionEndHour);
      const OraStart = `${date} ${startLabel}:00`;
      const OraFinal =
        selectionEndHour === 24
          ? `${addDays(date, 1)} 00:00:00`
          : `${date} ${endLabel}:00`;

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
            time: `${startLabel} – ${endLabel}`,
            status: requestedStatus === "In Asteptare" ? "waiting" : "confirmed",
          },
        },
      });
    } catch (err) {
      setError(
        err.response?.data?.error || "Nu am putut salva rezervarea."
      );
      needsAutoSelectRef.current = true;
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
      const endLabel =
        selectionEndHour === 24 ? "00:00" : formatHour(selectionEndHour);
      const res = await api.post("/waitlist", {
        TerenID: Number(teren.TerenID),
        DataRezervare: date,
        OraInceput: selectedTime,
        OraSfarsit: endLabel,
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

  const tarifOrar = Number(teren.TarifOrar) || 0;
  const totalPrice = selectedCount * tarifOrar;
  const intervalText =
    selectionStartHour !== null && selectionEndHour !== null
      ? `${formatHour(selectionStartHour)} – ${formatHour(selectionEndHour)}`
      : "—";
  const thumbUrl = resolveFacilityImageUrl(teren.ImagineUrl);

  return (
    <AppShell currentUser={currentUser} onSignOut={onSignOut}>
      <button className="cs-back-link" onClick={() => navigate("/")} type="button">
        ‹ &nbsp;Înapoi la facilități
      </button>

      <div className="cs-booking-facility">
        <div className="cs-facility-thumbnail" aria-hidden="true">
          {thumbUrl && !thumbBroken && (
            <img
              alt=""
              className="cs-facility-thumbnail-img"
              onError={() => setThumbBroken(true)}
              src={thumbUrl}
            />
          )}
        </div>
        <div className="cs-booking-facility-copy">
          <PageHeading>{teren.Denumire}</PageHeading>
          <p className="cs-page-subtitle">
            {teren.Sport} · {tarifOrar.toFixed(2)} RON / oră · Max. {maxOre}{" "}
            {maxOre === 1 ? "oră" : "ore"} consecutive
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
                    if (day !== date) {
                      needsAutoSelectRef.current = true;
                      setSelectedHours([]);
                      setDate(day);
                    }
                    setError("");
                    setRangeHint("");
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

          <div className="cs-booking-controls-row">
            <h2 className="cs-section-heading" style={{ marginBottom: 0 }}>
              Sloturi — {formatDate(date)}
            </h2>
            <button
              aria-expanded={showCustomInterval}
              className={`cs-button cs-button-small ${
                showCustomInterval ? "cs-button-primary" : "cs-button-secondary"
              }`}
              disabled={!teren.Disponibil || Boolean(activeMaintenanceBlock) || availableStartSlots.length === 0}
              onClick={() => {
                setShowCustomInterval((prev) => !prev);
                setRangeHint("");
              }}
              type="button"
            >
              Interval personalizat
            </button>
          </div>

          <p className="cs-booking-helper-text">
            Poți selecta un singur slot sau până la{" "}
            <strong>{maxOre}</strong>{" "}
            {maxOre === 1 ? "oră consecutivă" : "ore consecutive"} libere dând click pe ore adiacente.
          </p>

          {showCustomInterval && !activeMaintenanceBlock && availableStartSlots.length > 0 && (
            <div className="cs-custom-interval-panel">
              <div className="cs-custom-interval-grid">
                <div>
                  <label className="cs-field-label" htmlFor="booking-custom-start">
                    Ora început
                  </label>
                  <select
                    className="cs-filter-input cs-full-width"
                    id="booking-custom-start"
                    onChange={handleCustomStartChange}
                    value={customStartHour ?? ""}
                  >
                    {availableStartSlots.map((s) => (
                      <option key={s.hour} value={s.hour}>
                        {s.time}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="cs-field-label" htmlFor="booking-custom-end">
                    Ora sfârșit
                  </label>
                  <select
                    className="cs-filter-input cs-full-width"
                    id="booking-custom-end"
                    onChange={handleCustomEndChange}
                    value={customEndHour ?? ""}
                  >
                    {validEndHours.map((endH) => {
                      const hrs = endH - customStartHour;
                      return (
                        <option key={endH} value={endH}>
                          {formatHour(endH)} ({hrs} {hrs === 1 ? "oră" : "ore"})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
              <p className="cs-custom-interval-hint">
                Selecția este limitată automat la programul terenului, intervalele libere și maxim {maxOre}{" "}
                {maxOre === 1 ? "oră consecutivă" : "ore consecutive"}.
              </p>
            </div>
          )}

          {rangeHint && (
            <div className="cs-slot-hint" role="alert">
              {rangeHint}
            </div>
          )}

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
              const selected = selectedHours.includes(slot.hour);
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
                  onClick={() => handleSlotClick(slot)}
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
              ["Interval", intervalText],
              [
                "Durată",
                selectedCount > 0
                  ? `${selectedCount} ${selectedCount === 1 ? "oră" : "ore"}`
                  : "—",
              ],
              [
                "Status slot",
                selectedCount === 0
                  ? "—"
                  : isSlotOccupied
                    ? "Ocupat (poți intra pe listă)"
                    : "Disponibil",
              ],
              ["Tarif orar", `${tarifOrar.toFixed(2)} RON/oră`],
              ["Total de plată", selectedCount > 0 ? `${totalPrice.toFixed(2)} RON` : "—"],
            ]}
          />

          <p className="cs-booking-rule">
            Poți selecta până la {maxOre} {maxOre === 1 ? "oră" : "ore"} consecutive.
            Dacă un interval este ocupat, poți intra pe lista de așteptare și vei fi confirmat automat dacă rezervarea existentă se anulează.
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
                !isSelectionAvailable ||
                !teren.Disponibil ||
                Boolean(activeMaintenanceBlock)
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