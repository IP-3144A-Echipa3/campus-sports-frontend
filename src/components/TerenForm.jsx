import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  BookingDetails,
  FacilityStatus,
  PageHeading,
} from "./AppShell";
import api, { resolveFacilityImageUrl } from "../services/api";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const initialState = {
  Denumire: "",
  OraDeschidere: "08:00",
  OraInchidere: "22:00",
  Sport: "",
  TarifOrar: "",
  Disponibil: true,
  MaxOreConsecutive: "2",
  ImagineUrl: "",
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

  const fileInputRef = useRef(null);
  const imageSectionRef = useRef(null);

  const [formData, setFormData] = useState(initialState);
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState("");
  const [imageError, setImageError] = useState("");
  const [previewBroken, setPreviewBroken] = useState(false);

  const [isLoadingFacility, setIsLoadingFacility] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!selectedFile) {
      setFilePreviewUrl("");
      return undefined;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setFilePreviewUrl(objectUrl);
    setPreviewBroken(false);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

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
            MaxOreConsecutive: String(res.data.MaxOreConsecutive ?? 2),
            ImagineUrl: res.data.ImagineUrl || "",
          });
          setPreviewBroken(false);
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

  useEffect(() => {
    if (
      !isLoadingFacility &&
      searchParams.get("focus") === "imagine" &&
      imageSectionRef.current
    ) {
      imageSectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      fileInputRef.current?.focus();
    }
  }, [isLoadingFacility, searchParams]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
    if (name === "ImagineUrl") {
      setPreviewBroken(false);
      setImageError("");
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setImageError("");
    setPreviewBroken(false);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImageError("Format invalid. Încarcă o imagine JPG, PNG sau WEBP.");
      setSelectedFile(null);
      e.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setImageError("Imaginea depășește limita maximă de 5 MB.");
      setSelectedFile(null);
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
  };

  const handleRemoveImage = () => {
    setSelectedFile(null);
    setImageError("");
    setPreviewBroken(false);
    setFormData((prev) => ({ ...prev, ImagineUrl: "" }));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const activePreviewUrl =
    filePreviewUrl || resolveFacilityImageUrl(formData.ImagineUrl);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccessMessage("");
    setErrorMessage("");

    if (!formData.Denumire.trim() || !formData.Sport.trim()) {
      setErrorMessage("Completează denumirea terenului și sportul.");
      return;
    }

    const maxOre = Number(formData.MaxOreConsecutive);
    if (!Number.isInteger(maxOre) || maxOre < 1 || maxOre > 12) {
      setErrorMessage(
        "Numărul maxim de ore consecutive trebuie să fie un număr întreg între 1 și 12."
      );
      return;
    }

    if (imageError) {
      setErrorMessage(imageError);
      return;
    }

    const normalizedOpen =
      formData.OraDeschidere.length === 5
        ? `${formData.OraDeschidere}:00`
        : formData.OraDeschidere;
    const normalizedClose =
      formData.OraInchidere.length === 5
        ? `${formData.OraInchidere}:00`
        : formData.OraInchidere;

    setIsSubmitting(true);
    try {
      let res;

      if (selectedFile) {
        const fd = new FormData();
        fd.append("Denumire", formData.Denumire.trim());
        fd.append("OraDeschidere", normalizedOpen);
        fd.append("OraInchidere", normalizedClose);
        fd.append("Sport", formData.Sport.trim());
        fd.append("TarifOrar", String(Number(formData.TarifOrar) || 0));
        fd.append("Disponibil", String(Boolean(formData.Disponibil)));
        fd.append("MaxOreConsecutive", String(maxOre));
        fd.append("imagine", selectedFile);

        res = isEditMode
          ? await api.put(`/terenuri/${editId}`, fd)
          : await api.post("/terenuri", fd);
      } else {
        const payload = {
          Denumire: formData.Denumire.trim(),
          OraDeschidere: normalizedOpen,
          OraInchidere: normalizedClose,
          Sport: formData.Sport.trim(),
          TarifOrar: Number(formData.TarifOrar) || 0,
          Disponibil: Boolean(formData.Disponibil),
          MaxOreConsecutive: maxOre,
          ImagineUrl: formData.ImagineUrl.trim() || null,
        };

        res = isEditMode
          ? await api.put(`/terenuri/${editId}`, payload)
          : await api.post("/terenuri", payload);
      }

      setSuccessMessage(
        isEditMode
          ? "Terenul a fost actualizat cu succes!"
          : "Terenul a fost adăugat cu succes!"
      );

      if (isEditMode) {
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (res.data && "ImagineUrl" in res.data) {
          setFormData((prev) => ({
            ...prev,
            ImagineUrl: res.data.ImagineUrl || "",
          }));
        }
      } else {
        setFormData(initialState);
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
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
        <div className="cs-facility-thumbnail" aria-hidden="true">
          {activePreviewUrl && !previewBroken ? (
            <img
              alt=""
              className="cs-facility-thumbnail-img"
              onError={() => setPreviewBroken(true)}
              src={activePreviewUrl}
            />
          ) : null}
        </div>
        <div className="cs-booking-facility-copy">
          <PageHeading>
            {isEditMode ? "Editează teren" : "Adaugă teren nou"}
          </PageHeading>
          <p className="cs-page-subtitle">
            {isEditMode
              ? "Actualizează detaliile, imaginea, programul sau limita de ore consecutive"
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

              <div>
                <label className="cs-field-label" htmlFor="teren-max-ore">
                  Maxim ore consecutive per rezervare *
                </label>
                <input
                  className="cs-input"
                  id="teren-max-ore"
                  max={12}
                  min={1}
                  name="MaxOreConsecutive"
                  onChange={handleChange}
                  required
                  step="1"
                  type="number"
                  value={formData.MaxOreConsecutive}
                />
              </div>

              <div
                style={{
                  gridColumn: "1 / -1",
                  display: "flex",
                  alignItems: "center",
                  paddingTop: "6px",
                  paddingBottom: "14px",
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

            <div className="cs-image-upload-section" ref={imageSectionRef}>
              <h3 className="cs-section-heading" style={{ marginBottom: "8px" }}>
                Imagine teren
              </h3>
              <p className="cs-page-subtitle" style={{ marginTop: 0, marginBottom: "12px" }}>
                Încarcă o fotografie (JPG, PNG, WEBP, max. 5 MB) sau introdu un URL de imagine.
              </p>

              <div className="cs-image-upload-grid">
                <div className="cs-image-preview">
                  {activePreviewUrl && !previewBroken ? (
                    <img
                      alt={`Previzualizare ${formData.Denumire || "teren"}`}
                      className="cs-image-preview-img"
                      onError={() => setPreviewBroken(true)}
                      src={activePreviewUrl}
                    />
                  ) : (
                    <span className="cs-image-preview-empty">
                      {previewBroken
                        ? "Imaginea nu a putut fi încărcată"
                        : "Fără imagine"}
                    </span>
                  )}
                </div>

                <div className="cs-image-upload-fields">
                  <div>
                    <label className="cs-field-label" htmlFor="teren-imagine-file">
                      Încarcă fișier imagine
                    </label>
                    <input
                      accept="image/png,image/jpeg,image/webp"
                      className="cs-input cs-file-input"
                      id="teren-imagine-file"
                      onChange={handleFileChange}
                      ref={fileInputRef}
                      type="file"
                    />
                    {selectedFile && (
                      <p className="cs-image-file-note">
                        Fișier selectat: <strong>{selectedFile.name}</strong> (
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="cs-field-label" htmlFor="teren-imagine-url">
                      Sau URL imagine (opțional)
                    </label>
                    <input
                      className="cs-input"
                      id="teren-imagine-url"
                      name="ImagineUrl"
                      onChange={handleChange}
                      placeholder="https://... sau /uploads/terenuri/..."
                      type="text"
                      value={formData.ImagineUrl}
                    />
                  </div>

                  {imageError && (
                    <p className="cs-error cs-action-error" role="alert">
                      {imageError}
                    </p>
                  )}

                  {(selectedFile || formData.ImagineUrl) && (
                    <button
                      className="cs-button cs-button-small cs-button-secondary"
                      onClick={handleRemoveImage}
                      type="button"
                    >
                      Elimină imaginea
                    </button>
                  )}
                </div>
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
                  "Max. ore/rezervare",
                  `${formData.MaxOreConsecutive || 2} ${
                    Number(formData.MaxOreConsecutive) === 1 ? "oră" : "ore"
                  }`,
                ],
                [
                  "Imagine",
                  selectedFile
                    ? "Fișier nou selectat"
                    : formData.ImagineUrl.trim()
                      ? "Configurată"
                      : "Implicită",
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