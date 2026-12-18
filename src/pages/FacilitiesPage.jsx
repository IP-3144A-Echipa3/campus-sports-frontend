import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell, FacilityStatus, PageHeading } from "../components/AppShell";
import api, { resolveFacilityImageUrl } from "../services/api";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const SPORT_ICONS = {
  fotbal: "⚽",
  tenis: "🎾",
  baschet: "🏀",
  volei: "🏐",
  handbal: "🤾",
  badminton: "🏸",
};

function getSportIcon(sport) {
  const key = String(sport || "").trim().toLocaleLowerCase("ro");
  return SPORT_ICONS[key] || "🏟️";
}

function localToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function extractDateStr(val) {
  return String(val || "").slice(0, 10);
}

function extractHour(val) {
  const match = String(val || "").match(/[T ](\d{2}):/);
  return match ? parseInt(match[1], 10) : new Date(val).getHours();
}

function formatDate(date) {
  return new Intl.DateTimeFormat("ro-RO", {
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T12:00:00`));
}

function formatTimeShort(timeStr) {
  return timeStr ? timeStr.slice(0, 5) : "08:00";
}

function calculateSlotStats(teren, rezervari, selectedDate) {
  const startHour = parseInt((teren.OraDeschidere || "08:00:00").slice(0, 2), 10);
  const rawEndHour = parseInt((teren.OraInchidere || "22:00:00").slice(0, 2), 10);
  const endHour = rawEndHour === 0 ? 24 : rawEndHour;
  const totalSlots = Math.max(0, endHour - startHour);

  const occupiedHours = new Set();
  rezervari
    .filter(
      (r) =>
        Number(r.TerenID) === Number(teren.TerenID) &&
        r.Status !== "Anulata" &&
        extractDateStr(r.OraStart) === selectedDate
    )
    .forEach((b) => {
      const bStart = extractHour(b.OraStart);
      let bEnd = extractHour(b.OraFinal);
      const bStartDate = extractDateStr(b.OraStart);
      const bEndDate = extractDateStr(b.OraFinal);
      if (bEndDate && bStartDate && bEndDate > bStartDate) {
        bEnd = 24;
      } else if (bEnd <= bStart) {
        bEnd = bStart + 1;
      }

      for (let h = Math.max(startHour, bStart); h < Math.min(endHour, bEnd); h++) {
        occupiedHours.add(h);
      }
    });

  const availableSlots = Math.max(0, totalSlots - occupiedHours.size);
  return { availableSlots, totalSlots };
}

export function FacilitiesPage({ currentUser, onSignOut }) {
  const navigate = useNavigate();
  const [terenuri, setTerenuri] = useState([]);
  const [rezervari, setRezervari] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [brokenImages, setBrokenImages] = useState({});

  const [search, setSearch] = useState("");
  const [sportFilter, setSportFilter] = useState("Toate");
  const [date, setDate] = useState(localToday);

  // Maintenance modal state
  const [maintenanceTeren, setMaintenanceTeren] = useState(null);
  const [maintenanceBlocks, setMaintenanceBlocks] = useState([]);
  const [isLoadingBlocks, setIsLoadingBlocks] = useState(false);
  const [blockDate, setBlockDate] = useState(localToday);
  const [blockReason, setBlockReason] = useState("");
  const [blockError, setBlockError] = useState("");
  const [blockSuccess, setBlockSuccess] = useState("");
  const [isSavingBlock, setIsSavingBlock] = useState(false);

  // Quick Image Edit modal state (Admin)
  const imageInputRef = useRef(null);
  const [imageTeren, setImageTeren] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [imageFilePreview, setImageFilePreview] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [imageModalError, setImageModalError] = useState("");
  const [imageModalPreviewBroken, setImageModalPreviewBroken] = useState(false);
  const [isSavingImage, setIsSavingImage] = useState(false);

  const isAdmin = currentUser?.TipUser === "Admin";

  useEffect(() => {
    if (!imageFile) {
      setImageFilePreview("");
      return undefined;
    }
    const objUrl = URL.createObjectURL(imageFile);
    setImageFilePreview(objUrl);
    setImageModalPreviewBroken(false);
    return () => URL.revokeObjectURL(objUrl);
  }, [imageFile]);

  async function loadData() {
    setIsLoading(true);
    setError("");
    try {
      const [terenuriRes, rezervariRes] = await Promise.all([
        api.get("/terenuri"),
        api.get("/rezervari"),
      ]);
      setTerenuri(terenuriRes.data);
      setRezervari(rezervariRes.data);
    } catch (err) {
      setError(
        err.response?.data?.error || "Nu am putut încărca lista terenurilor sportive."
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleDeleteTeren(teren) {
    setActionError("");
    setActionSuccess("");
    if (!window.confirm(`Sigur dorești să ștergi "${teren.Denumire}"?`)) return;
    try {
      const res = await api.delete(`/terenuri/${teren.TerenID}`);
      setTerenuri((prev) => prev.filter((item) => item.TerenID !== teren.TerenID));
      setActionSuccess(res.data?.message || "Terenul a fost șters cu succes.");
    } catch (err) {
      setActionError(
        err.response?.data?.error || "Eroare la ștergerea terenului."
      );
    }
  }

  function openImageModal(teren) {
    setImageTeren(teren);
    setImageFile(null);
    setImageUrlInput(teren.ImagineUrl || "");
    setImageModalError("");
    setImageModalPreviewBroken(false);
    if (imageInputRef.current) {
      imageInputRef.current.value = "";
    }
  }

  function closeImageModal() {
    setImageTeren(null);
    setImageFile(null);
    setImageUrlInput("");
    setImageModalError("");
    setImageModalPreviewBroken(false);
  }

  function handleModalFileChange(e) {
    const file = e.target.files?.[0];
    setImageModalError("");
    setImageModalPreviewBroken(false);

    if (!file) {
      setImageFile(null);
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImageModalError("Format invalid. Încarcă JPG, PNG sau WEBP.");
      setImageFile(null);
      e.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setImageModalError("Imaginea depășește limita maximă de 5 MB.");
      setImageFile(null);
      e.target.value = "";
      return;
    }

    setImageFile(file);
  }

  async function handleSaveImage(e) {
    e.preventDefault();
    if (!imageTeren) return;

    setImageModalError("");
    setActionError("");
    setActionSuccess("");
    setIsSavingImage(true);

    try {
      let res;
      if (imageFile) {
        const fd = new FormData();
        fd.append("imagine", imageFile);
        res = await api.put(`/terenuri/${imageTeren.TerenID}/imagine`, fd);
      } else {
        const payload = {
          Denumire: imageTeren.Denumire,
          OraDeschidere: imageTeren.OraDeschidere,
          OraInchidere: imageTeren.OraInchidere,
          Sport: imageTeren.Sport,
          TarifOrar: Number(imageTeren.TarifOrar) || 0,
          Disponibil: Boolean(imageTeren.Disponibil),
          MaxOreConsecutive: Number(imageTeren.MaxOreConsecutive) || 2,
          ImagineUrl: imageUrlInput.trim() || null,
        };
        res = await api.put(`/terenuri/${imageTeren.TerenID}`, payload);
      }

      const updated = res.data?.teren || res.data;
      const newImageUrl =
        updated && "ImagineUrl" in updated
          ? updated.ImagineUrl
          : imageUrlInput.trim() || null;

      setTerenuri((prev) =>
        prev.map((item) =>
          item.TerenID === imageTeren.TerenID
            ? { ...item, ImagineUrl: newImageUrl }
            : item
        )
      );
      setBrokenImages((prev) => {
        const next = { ...prev };
        delete next[imageTeren.TerenID];
        return next;
      });
      setActionSuccess(`Imaginea pentru „${imageTeren.Denumire}” a fost actualizată.`);
      closeImageModal();
    } catch (err) {
      setImageModalError(
        err.response?.data?.error || "Nu am putut actualiza imaginea terenului."
      );
    } finally {
      setIsSavingImage(false);
    }
  }

  async function openMaintenanceModal(teren) {
    setMaintenanceTeren(teren);
    setMaintenanceBlocks([]);
    setBlockDate(localToday());
    setBlockReason("");
    setBlockError("");
    setBlockSuccess("");
    setIsLoadingBlocks(true);
    try {
      const res = await api.get(`/terenuri/${teren.TerenID}/maintenance`);
      setMaintenanceBlocks(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setBlockError(
        err.response?.data?.error ||
          "Nu am putut încărca datele de mentenanță."
      );
    } finally {
      setIsLoadingBlocks(false);
    }
  }

  function closeMaintenanceModal() {
    setMaintenanceTeren(null);
    setMaintenanceBlocks([]);
    setBlockError("");
    setBlockSuccess("");
  }

  async function handleAddMaintenanceBlock(e) {
    e.preventDefault();
    if (!maintenanceTeren) return;

    setBlockError("");
    setBlockSuccess("");

    if (!blockDate) {
      setBlockError("Te rugăm să selectezi o dată.");
      return;
    }

    setIsSavingBlock(true);
    try {
      const res = await api.post(
        `/terenuri/${maintenanceTeren.TerenID}/maintenance`,
        {
          DataBlocaj: blockDate,
          Motiv: blockReason.trim() || "Mentenanță suprafață",
        }
      );
      setMaintenanceBlocks((prev) =>
        [...prev, res.data].sort((a, b) =>
          String(a.DataBlocaj).localeCompare(String(b.DataBlocaj))
        )
      );
      setBlockReason("");
      setBlockSuccess("Data a fost blocată pentru mentenanță.");
    } catch (err) {
      setBlockError(
        err.response?.data?.error ||
          "Nu am putut bloca data pentru mentenanță."
      );
    } finally {
      setIsSavingBlock(false);
    }
  }

  async function handleRemoveMaintenanceBlock(blocajId) {
    if (!maintenanceTeren) return;
    setBlockError("");
    setBlockSuccess("");
    try {
      await api.delete(
        `/terenuri/${maintenanceTeren.TerenID}/maintenance/${blocajId}`
      );
      setMaintenanceBlocks((prev) =>
        prev.filter((item) => item.BlocajID !== blocajId)
      );
      setBlockSuccess("Blocajul de mentenanță a fost eliminat.");
    } catch (err) {
      setBlockError(
        err.response?.data?.error ||
          "Nu am putut elimina blocajul de mentenanță."
      );
    }
  }

  const sports = useMemo(() => {
    const uniqueMap = new Map();
    terenuri.forEach((t) => {
      if (!t.Sport) return;
      const trimmed = t.Sport.trim();
      const key = trimmed.toLocaleLowerCase("ro");
      if (trimmed && !uniqueMap.has(key)) {
        uniqueMap.set(key, trimmed);
      }
    });
    return Array.from(uniqueMap.values());
  }, [terenuri]);

  const visibleTerenuri = useMemo(() => {
    return terenuri.filter((teren) => {
      const matchesName = teren.Denumire
        .toLocaleLowerCase("ro")
        .includes(search.toLocaleLowerCase("ro").trim());
      const matchesSport =
        sportFilter === "Toate" ||
        (teren.Sport || "").trim().toLocaleLowerCase("ro") ===
          sportFilter.trim().toLocaleLowerCase("ro");
      return matchesName && matchesSport;
    });
  }, [terenuri, search, sportFilter]);

  function handleOpenBooking(teren) {
    if (!currentUser) {
      navigate("/login");
      return;
    }
    navigate(`/rezerva/${teren.TerenID}?date=${date}`);
  }

  const modalPreviewUrl =
    imageFilePreview || resolveFacilityImageUrl(imageUrlInput);

  return (
    <AppShell currentUser={currentUser} onSignOut={onSignOut}>
      {!currentUser && (
        <div className="cs-guest-banner">
          <span>
            Vizualizezi facilitățile ca <strong>vizitator</strong>. Autentifică-te pentru a rezerva un interval orar.
          </span>
          <Link to="/login" className="cs-inline-link" style={{ textDecoration: "none" }}>
            Autentificare →
          </Link>
        </div>
      )}

      <div className="cs-page-title-row">
        <div>
          <PageHeading>Facilități sportive</PageHeading>
          <p className="cs-page-subtitle">
            Disponibilitate · {formatDate(date)}
          </p>
        </div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          {isAdmin && (
            <Link
              to="/adauga-teren"
              className="cs-button cs-button-small cs-button-primary"
              style={{ textDecoration: "none" }}
            >
              + Adaugă teren
            </Link>
          )}
          <span className="cs-live-indicator">
            <span className="cs-live-dot" />
            Live
          </span>
        </div>
      </div>

      <div className="cs-filters">
        <input
          aria-label="Caută facilitate"
          className="cs-filter-input cs-search"
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Caută după denumire teren..."
          value={search}
        />

        <input
          aria-label="Dată"
          className="cs-filter-input"
          min={localToday()}
          onChange={(e) => setDate(e.target.value || localToday())}
          type="date"
          value={date}
        />

        <select
          aria-label="Sport"
          className="cs-filter-input"
          onChange={(e) => setSportFilter(e.target.value)}
          value={sportFilter}
        >
          <option value="Toate">Sport: Toate</option>
          {sports.map((sport) => (
            <option key={sport} value={sport}>
              {sport}
            </option>
          ))}
        </select>
      </div>

      {actionError && (
        <div className="cs-alert-error" role="alert">
          <span>{actionError}</span>
          <button
            aria-label="Închide mesajul"
            className="cs-alert-close"
            onClick={() => setActionError("")}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      {actionSuccess && (
        <p className="cs-form-success" role="status">
          {actionSuccess}
        </p>
      )}

      {isLoading && (
        <p className="cs-message" role="status">
          Se încarcă facilitățile...
        </p>
      )}
      {error && (
        <p className="cs-message cs-error" role="alert">
          {error}
        </p>
      )}

      <div className="cs-facility-grid">
        {visibleTerenuri.map((teren) => {
          const { availableSlots, totalSlots } = calculateSlotStats(
            teren,
            rezervari,
            date
          );

          const computedStatus = !teren.Disponibil
            ? "maintenance"
            : availableSlots > 0
              ? "available"
              : "busy";

          const imgUrl = resolveFacilityImageUrl(teren.ImagineUrl);
          const showRealImage = Boolean(imgUrl) && !brokenImages[teren.TerenID];
          const maxOre = Number(teren.MaxOreConsecutive) || 2;

          return (
            <article className="cs-facility-card" key={teren.TerenID}>
              <div className="cs-facility-image">
                {showRealImage ? (
                  <img
                    alt={teren.Denumire}
                    className="cs-facility-img"
                    loading="lazy"
                    onError={() =>
                      setBrokenImages((prev) => ({
                        ...prev,
                        [teren.TerenID]: true,
                      }))
                    }
                    src={imgUrl}
                  />
                ) : (
                  <div className="cs-facility-placeholder" aria-hidden="true">
                    <span className="cs-facility-placeholder-icon">
                      {getSportIcon(teren.Sport)}
                    </span>
                    <span className="cs-facility-placeholder-label">
                      {teren.Sport || "Facilitate sportivă"}
                    </span>
                  </div>
                )}
              </div>

              <h2 className="cs-facility-title">{teren.Denumire}</h2>
              <p className="cs-facility-meta">
                {teren.Sport} · Program {formatTimeShort(teren.OraDeschidere)}–
                {formatTimeShort(teren.OraInchidere)} ·{" "}
                <strong>{Number(teren.TarifOrar).toFixed(2)} RON/oră</strong>
              </p>

              <div className="cs-facility-badges-row">
                <FacilityStatus status={computedStatus} />
                <span className="cs-facility-limit-badge">
                  Max. {maxOre} {maxOre === 1 ? "oră" : "ore"} / rezervare
                </span>
              </div>

              <p className="cs-facility-availability">
                {!teren.Disponibil
                  ? "Teren indisponibil temporar"
                  : `${availableSlots} / ${totalSlots} intervale libere`}
              </p>

              <button
                className={`cs-button ${
                  computedStatus === "available"
                    ? "cs-button-primary"
                    : "cs-button-secondary"
                }`}
                disabled={!teren.Disponibil}
                onClick={() => handleOpenBooking(teren)}
                type="button"
              >
                {currentUser ? "Rezervă slot" : "Autentifică-te pentru rezervare"}
              </button>

              {isAdmin && (
                <div className="cs-card-actions">
                  <button
                    className="cs-button cs-button-small cs-button-secondary"
                    onClick={() => openImageModal(teren)}
                    type="button"
                  >
                    Editează imaginea
                  </button>
                  <button
                    className="cs-button cs-button-small cs-button-secondary"
                    onClick={() => navigate(`/editeaza-teren/${teren.TerenID}`)}
                    type="button"
                  >
                    Editează
                  </button>
                  <button
                    className="cs-button cs-button-small cs-button-secondary"
                    onClick={() => openMaintenanceModal(teren)}
                    type="button"
                  >
                    Mentenanță
                  </button>
                  <button
                    className="cs-button cs-button-small cs-button-danger"
                    onClick={() => handleDeleteTeren(teren)}
                    type="button"
                  >
                    Șterge
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {!isLoading && !error && visibleTerenuri.length === 0 && (
        <p className="cs-empty-state">
          Nu există facilități care să corespundă filtrelor selectate.
        </p>
      )}

      {/* Modal rapid pentru actualizarea imaginii (Admin) */}
      {imageTeren && (
        <div
          className="cs-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeImageModal();
          }}
          role="presentation"
        >
          <section
            aria-labelledby="image-modal-title"
            aria-modal="true"
            className="cs-modal-card"
            role="dialog"
          >
            <div className="cs-modal-header">
              <div>
                <h2
                  className="cs-summary-heading"
                  id="image-modal-title"
                  style={{ marginBottom: "4px" }}
                >
                  Imagine teren — {imageTeren.Denumire}
                </h2>
                <p className="cs-page-subtitle">
                  Încarcă o fotografie nouă (JPG, PNG, WEBP, max. 5 MB) sau actualizează URL-ul
                </p>
              </div>
              <button
                aria-label="Închide fereastra"
                className="cs-button cs-button-small cs-button-secondary"
                onClick={closeImageModal}
                type="button"
              >
                Închide
              </button>
            </div>

            <form onSubmit={handleSaveImage} style={{ marginTop: "14px" }}>
              <div className="cs-image-preview" style={{ height: "160px", width: "100%", marginBottom: "14px" }}>
                {modalPreviewUrl && !imageModalPreviewBroken ? (
                  <img
                    alt={`Previzualizare ${imageTeren.Denumire}`}
                    className="cs-image-preview-img"
                    onError={() => setImageModalPreviewBroken(true)}
                    src={modalPreviewUrl}
                  />
                ) : (
                  <span className="cs-image-preview-empty">
                    {imageModalPreviewBroken
                      ? "Imaginea nu a putut fi încărcată"
                      : "Fără imagine"}
                  </span>
                )}
              </div>

              <div style={{ marginBottom: "12px" }}>
                <label className="cs-field-label" htmlFor="modal-imagine-file">
                  Fișier imagine nou
                </label>
                <input
                  accept="image/png,image/jpeg,image/webp"
                  className="cs-input cs-file-input"
                  id="modal-imagine-file"
                  onChange={handleModalFileChange}
                  ref={imageInputRef}
                  type="file"
                />
                {imageFile && (
                  <p className="cs-image-file-note">
                    Selectat: <strong>{imageFile.name}</strong> (
                    {(imageFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                )}
              </div>

              <div style={{ marginBottom: "12px" }}>
                <label className="cs-field-label" htmlFor="modal-imagine-url">
                  Sau URL imagine (opțional)
                </label>
                <input
                  className="cs-input"
                  id="modal-imagine-url"
                  onChange={(e) => {
                    setImageUrlInput(e.target.value);
                    setImageModalPreviewBroken(false);
                    setImageModalError("");
                  }}
                  placeholder="https://... sau /uploads/terenuri/..."
                  type="text"
                  value={imageUrlInput}
                />
              </div>

              {imageModalError && (
                <p className="cs-error cs-action-error" role="alert">
                  {imageModalError}
                </p>
              )}

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", marginTop: "14px" }}>
                <button
                  className="cs-button cs-button-small cs-button-secondary"
                  disabled={isSavingImage || (!imageFile && !imageUrlInput)}
                  onClick={() => {
                    setImageFile(null);
                    setImageUrlInput("");
                    setImageModalPreviewBroken(false);
                    if (imageInputRef.current) imageInputRef.current.value = "";
                  }}
                  type="button"
                >
                  Elimină imaginea
                </button>

                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    className="cs-button cs-button-small cs-button-secondary"
                    disabled={isSavingImage}
                    onClick={closeImageModal}
                    type="button"
                  >
                    Anulează
                  </button>
                  <button
                    className="cs-button cs-button-small cs-button-primary"
                    disabled={isSavingImage}
                    type="submit"
                  >
                    {isSavingImage ? "Se salvează..." : "Salvează imaginea"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal mentenanță */}
      {maintenanceTeren && (
        <div
          className="cs-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMaintenanceModal();
          }}
          role="presentation"
        >
          <section
            aria-labelledby="maintenance-modal-title"
            aria-modal="true"
            className="cs-modal-card"
            role="dialog"
          >
            <div className="cs-modal-header">
              <div>
                <h2
                  className="cs-summary-heading"
                  id="maintenance-modal-title"
                  style={{ marginBottom: "4px" }}
                >
                  Blocare mentenanță — {maintenanceTeren.Denumire}
                </h2>
                <p className="cs-page-subtitle">
                  Blochează zile specifice în care terenul nu poate fi rezervat
                </p>
              </div>
              <button
                aria-label="Închide fereastra"
                className="cs-button cs-button-small cs-button-secondary"
                onClick={closeMaintenanceModal}
                type="button"
              >
                Închide
              </button>
            </div>

            <form
              onSubmit={handleAddMaintenanceBlock}
              style={{ display: "grid", gap: "10px", marginTop: "14px" }}
            >
              <div>
                <label className="cs-field-label" htmlFor="maintenance-date">
                  Dată blocaj *
                </label>
                <input
                  className="cs-input"
                  id="maintenance-date"
                  min={localToday()}
                  onChange={(e) => setBlockDate(e.target.value)}
                  required
                  type="date"
                  value={blockDate}
                />
              </div>

              <div>
                <label className="cs-field-label" htmlFor="maintenance-reason">
                  Motiv (opțional)
                </label>
                <input
                  className="cs-input"
                  id="maintenance-reason"
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="ex. Mentenanță suprafață"
                  type="text"
                  value={blockReason}
                />
              </div>

              {blockError && (
                <p className="cs-error cs-action-error" role="alert">
                  {blockError}
                </p>
              )}

              {blockSuccess && (
                <p className="cs-form-success" role="status">
                  {blockSuccess}
                </p>
              )}

              <button
                className="cs-button cs-button-small cs-button-primary"
                disabled={isSavingBlock}
                type="submit"
              >
                {isSavingBlock ? "Se salvează..." : "Blochează data"}
              </button>
            </form>

            <div style={{ marginTop: "18px" }}>
              <h3 className="cs-section-heading" style={{ marginBottom: "8px" }}>
                Zile blocate
              </h3>
              {isLoadingBlocks ? (
                <p className="cs-page-subtitle">Se încarcă blocajele...</p>
              ) : maintenanceBlocks.length === 0 ? (
                <p className="cs-page-subtitle">
                  Nu există blocaje de mentenanță pentru acest teren.
                </p>
              ) : (
                <ul className="cs-maintenance-list">
                  {maintenanceBlocks.map((block) => (
                    <li className="cs-maintenance-item" key={block.BlocajID}>
                      <div>
                        <strong>{extractDateStr(block.DataBlocaj)}</strong>
                        <p className="cs-page-subtitle" style={{ marginTop: "2px" }}>
                          {block.Motiv || "Mentenanță suprafață"}
                        </p>
                      </div>
                      <button
                        className="cs-button cs-button-small cs-button-danger"
                        onClick={() => handleRemoveMaintenanceBlock(block.BlocajID)}
                        type="button"
                      >
                        Elimină
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}