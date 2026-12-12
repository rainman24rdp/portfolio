import { createClient } from '@supabase/supabase-js';

const configuredUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseUrl = import.meta.env.DEV && configuredUrl === '/supabase'
  ? new URL(configuredUrl, window.location.origin).href
  : configuredUrl;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase credentials not found. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.');
}

// Password sign-in never needs a URL session. Keep recovery tokens out of
// the normal persisted session, even if an account is already signed in.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { detectSessionInUrl: false },
});

function readRecoveryLink() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  if (hash.get('type') !== 'recovery' || !hash.has('access_token')) return null;

  // Handle same-origin Site URL fallback before BrowserRouter reads the path.
  if (window.location.pathname !== '/reset-password') {
    window.history.replaceState(null, '', '/reset-password' + window.location.hash);
  }
  // The SDK validates the access token with Auth during initialization.
  // This separate, in-memory client is created once across React remounts.
  const { auth } = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storageKey: 'portfolio-recovery',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: true,
    },
  });
  return auth.getSession().then(({ data, error }) =>
    !error && data.session ? auth : null
  ).catch(() => null).finally(() => {
    window.history.replaceState(window.history.state, '', '/reset-password');
  });
}

let recovery = readRecoveryLink();

export function getRecovery() {
  return recovery;
}

export function clearRecovery() {
  recovery = null;
}
