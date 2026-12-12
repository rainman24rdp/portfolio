import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { PhotosProvider } from './contexts/PhotosContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Home from './pages/Home';
import About from './pages/About';
import Photography from './pages/Photography';
import Login from './pages/Login';
import { ForgotPassword, ResetPassword } from './pages/PasswordRecovery';
import { cometStaging } from './config/staging';
import './App.css';

const Consent = lazy(() => import('./pages/lab/Comet').then(m => ({ default: m.CometConsent })));

const Admin = lazy(() => import('./pages/Admin'));
const Lab = lazy(() => import('./pages/lab/Lab'));

function App() {
  return (
    <Router>
      <AuthProvider>
        <PhotosProvider>
          <Suspense fallback={<p role="status">Loading…</p>}>
            <Routes>
              <Route element={<Layout><Outlet /></Layout>}>
                <Route path="/" element={<Home />} />
                <Route path="/about" element={<About />} />
                <Route path="/photography" element={<Photography />} />
                <Route path="/login" element={<Login />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/admin" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
              </Route>
              {cometStaging && <Route path="/oauth/consent" element={<ProtectedRoute><Consent /></ProtectedRoute>} />}
              <Route path="/lab/*" element={<ProtectedRoute><Lab /></ProtectedRoute>} />
            </Routes>
          </Suspense>
        </PhotosProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
