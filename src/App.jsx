import { useState } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useNavigate,
} from "react-router-dom";

import api from "./services/api";
import { LoginPage } from "./pages/LoginPage";
import { FacilitiesPage } from "./pages/FacilitiesPage";
import { BookingPage } from "./pages/BookingPage";
import { ConfirmationPage } from "./pages/ConfirmationPage";
import { ReservationsPage } from "./pages/ReservationsPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { AdminAnalyticsPage } from "./pages/AdminAnalyticsPage";
import { AppShell } from "./components/AppShell";
import TerenForm from "./components/TerenForm";


function AppContent() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem("currentUser");
    return saved ? JSON.parse(saved) : null;
  });

  const extractUser = (data) => {
    if (Array.isArray(data)) return data[0] || null;
    if (data?.user) return data.user;
    return data;
  };

  const saveUserSession = (rawUser) => {
    const { Parola: _ignoredParola, parola: _ignoredLowerParola, ...safeUser } = rawUser || {};
    const normalizedUser = {
      ...safeUser,
      id: safeUser.UtilizatorID,
      name: safeUser.Nume,
      email: safeUser.Email,
      role: safeUser.TipUser,
    };
    localStorage.setItem("currentUser", JSON.stringify(normalizedUser));
    localStorage.setItem("user", JSON.stringify(normalizedUser));
    setCurrentUser(normalizedUser);
  };

  const handleSignIn = async (email, password) => {
    const res = await api.post("/utilizatori/login", {
      Email: email.trim(),
      Parola: password,
    });
    const token = res.data?.token;
    const user = extractUser(res.data);

    if (!token || !user || !user.UtilizatorID) {
      throw new Error("Răspuns invalid de la server la autentificare.");
    }

    localStorage.setItem("token", token);
    saveUserSession(user);
    navigate("/");
  };

  const handleSignUp = async (payload) => {
    const res = await api.post("/utilizatori/register", {
      Nume: payload.Nume?.trim?.() ?? payload.Nume,
      Email: payload.Email?.trim?.() ?? payload.Email,
      Telefon: payload.Telefon?.trim?.() ?? payload.Telefon,
      TipUser: payload.TipUser,
      Parola: payload.Parola ?? payload.parola,
    });
    const token = res.data?.token;
    const user = extractUser(res.data);

    if (!token || !user || !user.UtilizatorID) {
      throw new Error("Răspuns invalid de la server la înregistrare.");
    }

    localStorage.setItem("token", token);
    saveUserSession(user);
    navigate("/");
  };

  const handleSignOut = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("currentUser");
    localStorage.removeItem("user");
    setCurrentUser(null);
    navigate("/login");
  };

  return (
    <Routes>
      <Route
        path="/"
        element={
          <FacilitiesPage
            currentUser={currentUser}
            onSignOut={handleSignOut}
          />
        }
      />

      <Route
        path="/login"
        element={
          <LoginPage onSignIn={handleSignIn} onSignUp={handleSignUp} />
        }
      />

      <Route
        path="/rezerva/:id"
        element={
          currentUser ? (
            <BookingPage
              currentUser={currentUser}
              onSignOut={handleSignOut}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/confirmare"
        element={
          currentUser ? (
            <ConfirmationPage
              currentUser={currentUser}
              onSignOut={handleSignOut}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/rezervari"
        element={
          currentUser ? (
            <ReservationsPage
              currentUser={currentUser}
              onSignOut={handleSignOut}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/notificari"
        element={
          currentUser ? (
            <NotificationsPage
              currentUser={currentUser}
              onSignOut={handleSignOut}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/profil"
        element={
          currentUser ? (
            <ProfilePage
              key={currentUser.UtilizatorID ?? currentUser.id}
              currentUser={currentUser}
              onUserUpdated={saveUserSession}
              onSignOut={handleSignOut}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/adauga-teren"
        element={
          currentUser?.TipUser === "Admin" ? (
            <AppShell currentUser={currentUser} onSignOut={handleSignOut}>
              <TerenForm key="create" />
            </AppShell>
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      <Route
        path="/editeaza-teren/:id"
        element={
          currentUser?.TipUser === "Admin" ? (
            <AppShell currentUser={currentUser} onSignOut={handleSignOut}>
              <TerenForm key="edit" />
            </AppShell>
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      <Route
        path="/admin/statistici"
        element={
          currentUser?.TipUser === "Admin" ? (
            <AdminAnalyticsPage
              currentUser={currentUser}
              onSignOut={handleSignOut}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}