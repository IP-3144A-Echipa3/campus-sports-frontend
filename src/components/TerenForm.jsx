import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  BookingDetails,
  FacilityStatus,
  PageHeading,
} from "./AppShell";
import api from "../services/api";

const initialState = {
  Denumire: "",
  OraDeschidere: "08:00",
  OraInchidere: "22:00",
  Sport: "",
  TarifOrar: "",
  Disponibil: true,
};

const SPORT_SUGGESTIONS = [
  "Fotbal",
  "Tenis",
  "Baschet",
  "Volei",
  "Handbal",
  "Badminton",
];

function TerenForm({ onSuccess }) {
  const navigate = useNavigate();
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const editId = paramId || searchParams.get("edit");
  const isEditMode = Boolean(editId);

  const [formData, setFormData] = useState(initialState);
  const [isLoadingFacility, setIsLoadingFacility] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!editId) return;

    let cancelled = false;
    async function loadFacility() {
      setIsLoadingFacility(true);
      setErrorMessage("");
      try {
        const res = await api.get(`/terenuri/${editId}`);
        if (!cancelled && res.data) {
          setFormData({
            Denumire: res.data.Denumire || "",
            OraDeschidere: (res.data.OraDeschidere || "08:00").slice(0, 5),
            OraInchidere: (res.data.OraInchidere || "22:00").slice(0, 5),
            Sport: res.data.Sport || "",
            TarifOrar:
              res.data.TarifOrar !== undefined && res.data.TarifOrar !== null
                ? String(res.data.TarifOrar)
                : "",
            Disponibil: Boolean(res.data.Disponibil),
          });
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err.response?.data?.error ||
              "Nu am putut încărca detaliile terenului."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingFacility(false);
        }
      }
    }

    loadFacility();
    return () => {
      cancelled = true;
    };
  }, [editId]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccessMessage("");
    setErrorMessage("");

    if (!formData.Denumire.trim() || !formData.Sport.trim()) {
      setErrorMessage("Completează denumirea terenului și sportul.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        Denumire: formData.Denumire.trim(),
        OraDeschidere:
          formData.OraDeschidere.length === 5
            ? `${formData.OraDeschidere}:00`
            : formData.OraDeschidere,
        OraInchidere:
          formData.OraInchidere.length === 5
            ? `${formData.OraInchidere}:00`
            : formData.OraInchidere,
        Sport: formData.Sport.trim(),
        TarifOrar: Number(formData.TarifOrar) || 0,
        Disponibil: Boolean(formData.Disponibil),
      };

      const res = isEditMode
        ? await api.put(`/terenuri/${editId}`, payload)
        : await api.post("/terenuri", payload);

      setSuccessMessage(
        isEditMode
          ? "Terenul a fost actualizat cu succes!"
          : "Terenul a fost adăugat cu succes!"
      );

      if (!isEditMode) {
        setFormData(initialState);
      }

      if (typeof onSuccess === "function") {
        onSuccess(res.data);
      }
    } catch (error) {
      console.error(error);
      setErrorMessage(
        error.response?.data?.error ||
          (isEditMode
            ? "A apărut o eroare la actualizarea terenului."
            : "A apărut o eroare la adăugarea terenului.")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <button
        className="cs-back-link"
        onClick={() => navigate("/")}
        type="button"
      >
        ‹ &nbsp;Înapoi la facilități
      </button>

      <div className="cs-booking-facility">
        <div className="cs-facility-thumbnail" aria-hidden="true" />
        <div className="cs-booking-facility-copy">
          <PageHeading>
            {isEditMode ? "Editează teren" : "Adaugă teren nou"}
          </PageHeading>
          <p className="cs-page-subtitle">
            {isEditMode
              ? "Actualizează detaliile, programul sau disponibilitatea terenului"
              : "Completează detaliile bazei sportive pentru a o publica în platformă"}
          </p>
        </div>
        <FacilityStatus
          status={formData.Disponibil ? "available" : "maintenance"}
        />
      </div>

      {isLoadingFacility ? (
        <p className="cs-message" role="status">
          Se încarcă detaliile terenului...
        </p>
      ) : (
        <form className="cs-booking-layout" onSubmit={handleSubmit}>
          <section
            className="cs-booking-summary"
            style={{ padding: "22px 24px" }}
          >
            <h2 className="cs-summary-heading">Informații generale</h2>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "0 16px",
              }}
            >
              <div>
                <label className="cs-field-label" htmlFor="teren-denumire">
                  Denumire teren *
                </label>
                <input
                  className="cs-input"
                  id="teren-denumire"
                  name="Denumire"
                  onChange={handleChange}
                  placeholder="ex. Teren Sintetic 2"
                  required
                  type="text"
                  value={formData.Denumire}
                />
              </div>

              <div>
                <label className="cs-field-label" htmlFor="teren-sport">
                  Sport *
                </label>
                <input
                  className="cs-input"
                  id="teren-sport"
                  list="sport-options"
                  name="Sport"
                  onChange={handleChange}
                  placeholder="ex. Fotbal, Tenis, Baschet"
                  required
                  type="text"
                  value={formData.Sport}
                />
                <datalist id="sport-options">
                  {SPORT_SUGGESTIONS.map((sport) => (
                    <option key={sport} value={sport} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="cs-field-label" htmlFor="teren-deschidere">
                  Ora deschidere *
                </label>
                <input
                  className="cs-input"
                  id="teren-deschidere"
                  name="OraDeschidere"
                  onChange={handleChange}
                  required
                  type="time"
                  value={formData.OraDeschidere}
                />
              </div>

              <div>
                <label className="cs-field-label" htmlFor="teren-inchidere">
                  Ora închidere *
                </label>
                <input
                  className="cs-input"
                  id="teren-inchidere"
                  name="OraInchidere"
                  onChange={handleChange}
                  required
                  type="time"
                  value={formData.OraInchidere}
                />
              </div>

              <div>
                <label className="cs-field-label" htmlFor="teren-tarif">
                  Tarif orar (RON) *
                </label>
                <input
                  className="cs-input"
                  id="teren-tarif"
                  min="0"
                  name="TarifOrar"
                  onChange={handleChange}
                  placeholder="ex. 150"
                  required
                  step="1"
                  type="number"
                  value={formData.TarifOrar}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  paddingTop: "10px",
                }}
              >
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "9px",
                    fontSize: "13px",
                    fontWeight: 500,
                    color: "#0f172a",
                    cursor: "pointer",
                  }}
                >
                  <input
                    checked={formData.Disponibil}
                    name="Disponibil"
                    onChange={handleChange}
                    style={{
                      width: "16px",
                      height: "16px",
                      accentColor: "#2563eb",
                    }}
                    type="checkbox"
                  />
                  <span>Disponibil imediat pentru rezervări</span>
                </label>
              </div>
            </div>
          </section>

          <aside className="cs-booking-summary">
            <h2 className="cs-summary-heading">Rezumat facilitate</h2>
            <BookingDetails
              rows={[
                ["Denumire", formData.Denumire.trim() || "—"],
                ["Sport", formData.Sport.trim() || "—"],
                [
                  "Program",
                  formData.OraDeschidere && formData.OraInchidere
                    ? `${formData.OraDeschidere} – ${formData.OraInchidere}`
                    : "—",
                ],
                [
                  "Tarif orar",
                  formData.TarifOrar !== ""
                    ? `${Number(formData.TarifOrar).toFixed(2)} RON`
                    : "—",
                ],
                [
                  "Status",
                  formData.Disponibil ? "Disponibil" : "Indisponibil",
                ],
              ]}
            />

            <p className="cs-booking-rule">
              Intervalele orare de câte o oră vor fi generate automat între ora de
              deschidere și ora de închidere configurate.
            </p>

            {errorMessage && (
              <p className="cs-error cs-action-error" role="alert">
                {errorMessage}
              </p>
            )}

            {successMessage && (
              <div
                className="cs-live-indicator"
                role="status"
                style={{
                  width: "100%",
                  justifyContent: "center",
                  padding: "8px 12px",
                  marginBottom: "10px",
                  borderRadius: "9px",
                }}
              >
                <span className="cs-live-dot" />
                {successMessage}
              </div>
            )}

            <button
              className="cs-button cs-button-primary cs-full-width"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting
                ? "Se salvează..."
                : isEditMode
                  ? "Salvează modificările"
                  : "Adaugă teren"}
            </button>

            <button
              className="cs-button cs-button-secondary cs-full-width cs-waitlist-button"
              disabled={isSubmitting}
              onClick={() => navigate("/")}
              type="button"
            >
              Anulează
            </button>
          </aside>
        </form>
      )}
    </div>
  );
}

export default TerenForm;
