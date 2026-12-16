import { useState, type FormEvent } from "react";
import { PasswordInput } from "../components/PasswordInput";
import {
  PHONE_VALIDATION_ERROR,
  validateOptionalPhone,
} from "../utils/validation";

interface LoginPageProps {
  onSignIn: (email: string, password: string) => Promise<void> | void;
  onSignUp: (data: { Nume: string; Email: string; Telefon: string; TipUser: string; Parola: string }) => Promise<void> | void;
}

export function LoginPage({ onSignIn, onSignUp }: LoginPageProps) {
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [nume, setNume] = useState("");
  const [email, setEmail] = useState("");
  const [telefon, setTelefon] = useState("");
  const [tipUser, setTipUser] = useState("Student");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Te rugăm să introduci emailul și parola.");
      return;
    }
    if (password.length < 6) {
      setError("Parola trebuie să aibă minim 6 caractere.");
      return;
    }
    if (isSigningUp && !nume.trim()) {
      setError("Te rugăm să introduci numele complet.");
      return;
    }

    const phoneCheck = validateOptionalPhone(telefon);
    if (isSigningUp && !phoneCheck.isValid) {
      setError(PHONE_VALIDATION_ERROR);
      return;
    }

    setIsSubmitting(true);

    try {
      if (isSigningUp) {
        await onSignUp({
          Nume: nume.trim(),
          Email: trimmedEmail,
          Telefon: phoneCheck.normalized,
          TipUser: tipUser,
          Parola: password,
        });
      } else {
        await onSignIn(trimmedEmail, password);
      }
    } catch (submissionError: any) {
      const serverError = submissionError?.response?.data?.error;
      const status = submissionError?.response?.status;
      if (serverError) {
        setError(serverError);
      } else if (status === 401) {
        setError("Email sau parolă incorectă.");
      } else if (status === 400) {
        setError("Date invalide. Verifică emailul și parola.");
      } else if (submissionError?.isAxiosError) {
        setError("Eroare de comunicare cu serverul. Încearcă din nou.");
      } else if (submissionError instanceof Error && submissionError.message) {
        setError(submissionError.message);
      } else {
        setError("Nu am putut procesa solicitarea.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="cs-auth-page">
      <section className="cs-auth-card" data-node-id="1:3">
        <div className="cs-login-mark">CS</div>

        <h1 className="cs-login-title">Campus Sports Booking</h1>
        <p className="cs-login-subtitle">
          Rezervă facilitățile sportive ale campusului
        </p>

        <form className="cs-login-form" onSubmit={handleSubmit}>
          {isSigningUp && (
            <>
              <label className="cs-field-label" htmlFor="campus-name">
                Nume complet
              </label>
              <input
                className="cs-input"
                id="campus-name"
                onChange={(e) => setNume(e.target.value)}
                placeholder="Ion Popescu"
                required
                type="text"
                value={nume}
              />
            </>
          )}

          <label className="cs-field-label" htmlFor="campus-email">
            Email instituțional
          </label>
          <input
            autoComplete="email"
            className="cs-input"
            id="campus-email"
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@univ.ro"
            required
            type="email"
            value={email}
          />

          {isSigningUp && (
            <>
              <label className="cs-field-label" htmlFor="campus-phone">
                Telefon
              </label>
              <input
                className="cs-input"
                id="campus-phone"
                onChange={(e) => setTelefon(e.target.value)}
                placeholder="0740123456"
                type="tel"
                value={telefon}
              />

              <label className="cs-field-label" htmlFor="campus-role">
                Rol
              </label>
              <select
                className="cs-input"
                id="campus-role"
                onChange={(e) => setTipUser(e.target.value)}
                value={tipUser}
              >
                <option value="Student">Student</option>
                <option value="Profesor">Profesor</option>
              </select>
            </>
          )}

          <label className="cs-field-label" htmlFor="campus-password">
            Parolă
          </label>
          <PasswordInput
            autoComplete={isSigningUp ? "new-password" : "current-password"}
            id="campus-password"
            key={isSigningUp ? "signup" : "login"}
            minLength={6}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            value={password}
          />

          <p aria-live="polite" className="cs-form-error">
            {error}
          </p>

          <button
            className="cs-button cs-button-primary cs-login-submit"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting
              ? "Se procesează..."
              : isSigningUp
                ? "Creează cont"
                : "Autentificare"}
          </button>
        </form>

        <p className="cs-login-footnote">
          Acces diferențiat: Student · Cadru didactic
        </p>

        <button
          className="cs-text-button cs-account-toggle"
          onClick={() => {
            setIsSigningUp((current) => !current);
            setError("");
          }}
          type="button"
        >
          {isSigningUp ? "Ai deja cont? Autentifică-te" : "Creează un cont"}
        </button>
      </section>
    </main>
  );
}