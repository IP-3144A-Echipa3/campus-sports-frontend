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

function localTodayStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
}

// Convert a backend Teren + today's bookings into Builder's Facility interface
export function mapTerenToFacility(teren, allBookings = []) {
  const startHour = Number((teren.OraDeschidere || "08:00:00").slice(0, 2));
  const rawEndHour = Number((teren.OraInchidere || "22:00:00").slice(0, 2));
  const endHour = rawEndHour === 0 ? 24 : rawEndHour;
  const totalSlots = Math.max(1, endHour - startHour);

  const today = localTodayStr();
  const occupiedHours = new Set();

  allBookings
    .filter(
      (b) =>
        Number(b.TerenID) === Number(teren.TerenID) &&
        b.Status !== "Anulata" &&
        extractDateStr(b.OraStart) === today
    )
    .forEach((b) => {
      const { bStart, bEnd } = getBookingHourRange(b);
      for (let h = Math.max(startHour, bStart); h < Math.min(endHour, bEnd); h++) {
        occupiedHours.add(h);
      }
    });

  const availableSlots = teren.Disponibil
    ? Math.max(0, totalSlots - occupiedHours.size)
    : 0;

  let status = "available";
  if (!teren.Disponibil) status = "maintenance";
  else if (availableSlots === 0) status = "busy";

  return {
    id: String(teren.TerenID),
    name: teren.Denumire,
    category: teren.Sport,
    location: `${teren.TarifOrar} RON / oră`,
    capacity: 12,
    status,
    available: availableSlots,
    total: totalSlots,
    imagineUrl: teren.ImagineUrl || "",
    maxOreConsecutive: Number(teren.MaxOreConsecutive) || 2,
    raw: teren,
  };
}

// Generate hourly slots from OraDeschidere..OraInchidere and mark busy ones from Rezervari
export function buildSlotsForDate(facility, date, allBookings = []) {
  const startHour = Number((facility.raw?.OraDeschidere || "08:00:00").slice(0, 2));
  const rawEndHour = Number((facility.raw?.OraInchidere || "22:00:00").slice(0, 2));
  const endHour = rawEndHour === 0 ? 24 : rawEndHour;

  const dayBookings = allBookings.filter(
    (b) =>
      Number(b.TerenID) === Number(facility.id) &&
      b.Status !== "Anulata" &&
      extractDateStr(b.OraStart) === date
  );

  const slots = [];
  for (let h = startHour; h < endHour; h++) {
    const timeLabel = `${String(h).padStart(2, "0")}:00`;
    const isBooked = dayBookings.some((b) => {
      const { bStart, bEnd } = getBookingHourRange(b);
      return h >= bStart && h < bEnd;
    });

    slots.push({
      time: timeLabel,
      status: isBooked ? "busy" : "available",
    });
  }
  return slots;
}

// Convert a backend Rezervare into Builder's Booking interface
export function mapRezervareToBooking(rez, terenuriMap = {}) {
  const teren = terenuriMap[Number(rez.TerenID)];
  const date = extractDateStr(rez.OraStart);
  const startHour = extractHour(rez.OraStart);
  const { bEnd } = getBookingHourRange(rez);
  const startTime = `${String(startHour).padStart(2, "0")}:00`;
  const endTime = `${String(bEnd).padStart(2, "0")}:00`;

  return {
    id: String(rez.RezervareID),
    facilityId: String(rez.TerenID),
    facilityName: teren ? teren.Denumire : `Teren #${rez.TerenID}`,
    location: teren ? `${teren.Sport} · ${teren.TarifOrar} RON/h` : "Campus Sportiv",
    date,
    time: bEnd - startHour > 1 ? `${startTime} – ${endTime}` : startTime,
    status: rez.Status === "In Asteptare" ? "waiting" : "confirmed",
    rawStatus: rez.Status,
    utilizatorId: rez.UtilizatorID,
  };
}