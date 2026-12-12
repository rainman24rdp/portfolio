import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/useAuth';
import { supabase } from '../lib/supabase';

function AdminAccess({ user, children }) {
  const [status, setStatus] = useState('checking');
  const { signOut } = useAuth();

  useEffect(() => {
    let active = true;
    let request = 0;
    async function verify() {
      const current = ++request;
      try {
        // The database only exposes the caller's own membership.
        const { data, error } = await supabase.from('portfolio_admins')
          .select('user_id').eq('user_id', user.id).maybeSingle();
        if (error) throw error;
        if (active && current === request) setStatus(data?.user_id === user.id ? 'allowed' : 'denied');
      } catch {
        if (active && current === request) setStatus('error');
      }
    }
    verify();
    window.addEventListener('focus', verify);
    return () => {
      active = false;
      window.removeEventListener('focus', verify);
    };
  }, [user]);

  if (status === 'checking') return <p role="status">Checking access…</p>;
  if (status === 'allowed') return children;
  return (
    <section>
      <h1>{status === 'denied' ? 'Admin access required' : 'Unable to verify access'}</h1>
      <button onClick={() => signOut().catch(() => setStatus('error'))}>Sign out</button>
    </section>
  );
}

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();

  if (loading) return <p role="status">Loading…</p>;
  if (!user) return <Navigate to="/login" state={{ from: pathname === '/oauth/consent' ? pathname + search : pathname }} replace />;
  return <AdminAccess key={user.id} user={user}>{children}</AdminAccess>;
}
