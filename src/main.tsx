import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './index.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { Alert, Button } from './components/ui';
import LoginPage from './pages/LoginPage';
import EventsPage from './pages/EventsPage';
import EventDetailPage from './pages/EventDetailPage';
import PassportPage from './pages/PassportPage';
import IdeasPage from './pages/IdeasPage';
import OrganizerPage from './pages/OrganizerPage';
import AdminPage from './pages/AdminPage';
import NotFoundPage from './pages/NotFoundPage';

function Protected({ children, roles }: { children: React.ReactElement; roles?: string[] }) {
  const { profile, loading, status, profileError, reloadProfile } = useAuth();
  if (loading) return <div className="p-8 text-ink/60 text-sm">Carregando…</div>;
  if (status === 'error' || status === 'no_profile') {
    return (
      <div className="mx-auto max-w-md space-y-3 p-8">
        <Alert kind="error">{profileError ?? 'Não foi possível carregar o seu perfil.'}</Alert>
        <Button onClick={reloadProfile}>Tentar novamente</Button>
      </div>
    );
  }
  if (!profile) return <Navigate to="/entrar" replace />;
  if (roles && !roles.includes(profile.role)) {
    return <div className="p-8 text-sm text-red-300">Você não tem permissão para acessar esta página.</div>;
  }
  return children;
}

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/entrar" element={<LoginPage />} />
          <Route path="/" element={<Navigate to="/eventos" replace />} />
          <Route path="/eventos" element={<Protected><EventsPage /></Protected>} />
          <Route path="/eventos/:id" element={<Protected><EventDetailPage /></Protected>} />
          <Route path="/passaporte" element={<Protected><PassportPage /></Protected>} />
          <Route path="/ideias" element={<Protected><IdeasPage /></Protected>} />
          <Route path="/organizacao" element={<Protected roles={['organizador', 'admin']}><OrganizerPage /></Protected>} />
          <Route path="/admin" element={<Protected roles={['admin']}><AdminPage /></Protected>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
