import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { AppShell, PageHeading } from "../components/AppShell";
import { PasswordInput } from "../components/PasswordInput";
import api from "../services/api";
import {
  PHONE_VALIDATION_ERROR,
  validateOptionalPhone,
} from "../utils/validation";

interface UserSession {
  UtilizatorID?: number;
  id?: number;
  Nume?: string;
  Email?: string;
  Telefon?: string;
  TipUser?: string;
}

interface ProfilePageProps {
  currentUser: UserSession | null;
  onUserUpdated: (user: UserSession) => void;
  onSignOut: () => void;
}

export function ProfilePage({
  currentUser,
  onUserUpdated,
  onSignOut,
}: ProfilePageProps) {
  const navigate = useNavigate();

  const [nume, setNume] = useState(currentUser?.Nume || "");
  const [telefon, setTelefon] = useState(currentUser?.Telefon || "");
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  const userId = currentUser.UtilizatorID ?? currentUser.id;

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError("");
    setProfileSuccess("");

    const trimmedNume = nume.trim();
    if (!trimmedNume) {
      setProfileError("Te rugăm să introduci numele complet.");
      return;
    }

    const phoneCheck = validateOptionalPhone(telefon);
    if (!phoneCheck.isValid) {
      setProfileError(PHONE_VALIDATION_ERROR);
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await api.put(`/utilizatori/${userId}`, {
        Nume: trimmedNume,
        Telefon: phoneCheck.normalized,
      });
      const updatedUser = res.data?.user || res.data;
      setNume(updatedUser?.Nume ?? trimmedNume);
      setTelefon(updatedUser?.Telefon ?? phoneCheck.normalized);
      onUserUpdated(updatedUser);
      setProfileSuccess("Datele profilului au fost actualizate cu succes.");
    } catch (err: any) {
      setProfileError(
        err?.response?.data?.error ||
          "Nu am putut actualiza datele profilului."
      );
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Te rugăm să completezi toate câmpurile pentru parolă.");
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError("Parola nouă trebuie să aibă minim 6 caractere.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Parola nouă și confirmarea nu coincid.");
      return;
    }

    setIsSavingPassword(true);
    try {
      const res = await api.put(`/utilizatori/${userId}/password`, {
        currentPassword,
        newPassword,
      });
      setPasswordSuccess(
        res.data?.message || "Parola a fost actualizată cu succes."
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setPasswordError(
        err?.response?.data?.error || "Nu am putut actualiza parola."
      );
    } finally {
      setIsSavingPassword(false);
    }
  }

  return (
    <AppShell currentUser={currentUser} onSignOut={onSignOut}>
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
          <PageHeading>Profilul meu</PageHeading>
          <p className="cs-page-subtitle">
            Gestionează datele personale și parola contului tău
          </p>
        </div>
      </div>

      <div className="cs-profile-grid">
        <section className="cs-booking-summary cs-profile-card">
          <h2 className="cs-summary-heading">Date profil</h2>

          <form className="cs-login-form" onSubmit={handleProfileSubmit}>
            <label className="cs-field-label" htmlFor="profile-email">
              Email instituțional
            </label>
            <input
              className="cs-input"
              disabled
              id="profile-email"
              readOnly
              type="email"
              value={currentUser.Email || ""}
            />

            <label className="cs-field-label" htmlFor="profile-role">
              Rol
            </label>
            <input
              className="cs-input"
              disabled
              id="profile-role"
              readOnly
              type="text"
              value={currentUser.TipUser || ""}
            />

            <label className="cs-field-label" htmlFor="profile-name">
              Nume complet
            </label>
            <input
              className="cs-input"
              id="profile-name"
              onChange={(e) => setNume(e.target.value)}
              placeholder="Ion Popescu"
              required
              type="text"
              value={nume}
            />

            <label className="cs-field-label" htmlFor="profile-phone">
              Telefon
            </label>
            <input
              className="cs-input"
              id="profile-phone"
              onChange={(e) => setTelefon(e.target.value)}
              placeholder="0740123456"
              type="tel"
              value={telefon}
            />

            {profileError && (
              <p className="cs-form-error" role="alert">
                {profileError}
              </p>
            )}

            {profileSuccess && (
              <p className="cs-form-success" role="status">
                {profileSuccess}
              </p>
            )}

            <button
              className="cs-button cs-button-primary cs-full-width"
              disabled={isSavingProfile}
              type="submit"
            >
              {isSavingProfile ? "Se salvează..." : "Salvează datele"}
            </button>
          </form>
        </section>

        <section className="cs-booking-summary cs-profile-card">
          <h2 className="cs-summary-heading">Schimbare parolă</h2>

          <form className="cs-login-form" onSubmit={handlePasswordSubmit}>
            <label className="cs-field-label" htmlFor="profile-current-password">
              Parola curentă
            </label>
            <PasswordInput
              autoComplete="current-password"
              id="profile-current-password"
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              required
              value={currentPassword}
            />

            <label className="cs-field-label" htmlFor="profile-new-password">
              Parola nouă
            </label>
            <PasswordInput
              autoComplete="new-password"
              id="profile-new-password"
              minLength={6}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minim 6 caractere"
              required
              value={newPassword}
            />

            <label className="cs-field-label" htmlFor="profile-confirm-password">
              Confirmă parola nouă
            </label>
            <PasswordInput
              autoComplete="new-password"
              id="profile-confirm-password"
              minLength={6}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repetă parola nouă"
              required
              value={confirmPassword}
            />

            {passwordError && (
              <p className="cs-form-error" role="alert">
                {passwordError}
              </p>
            )}

            {passwordSuccess && (
              <p className="cs-form-success" role="status">
                {passwordSuccess}
              </p>
            )}

            <button
              className="cs-button cs-button-primary cs-full-width"
              disabled={isSavingPassword}
              type="submit"
            >
              {isSavingPassword ? "Se actualizează..." : "Actualizează parola"}
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
