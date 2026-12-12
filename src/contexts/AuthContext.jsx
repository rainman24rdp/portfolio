import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { AuthContext } from './useAuth';

async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    // Supabase delivers INITIAL_SESSION and subsequent changes through one listener.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, current) => setSession(current)
    );
    return () => subscription.unsubscribe();
  }, []);

  const value = { user: session?.user, loading: session === undefined, signIn, signOut };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
