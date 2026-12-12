import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import './Comet.css';

function useStatus() {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    async function fetchStatus() {
      try {
        const { data, error } = await supabase.rpc('parm_comet_status');
        if (error || !Array.isArray(data?.clients) || !Array.isArray(data?.receipts)) throw Error();
        if (active) setResult(data);
      } catch {
        if (active) setResult({ failed: true });
      }
    }
    fetchStatus();
    return () => { active = false; };
  }, [revision]);
  return [result, () => { setResult(null); setRevision(i => i + 1); }];
}

export function CometPanel() {
  const [result, refresh] = useStatus();
  return <section className="comet" aria-label="Comet staging">
    <h2>Dot inbox · Staging</h2>
    <p>Only the synthetic comet note is accepted. This test stays separate from your vault.</p>
    <div role="status">{!result ? 'Checking receipts…' : result.failed ? 'Could not verify staging.' :
      <>
        <strong>{result.clients.length ? 'OAuth client enrolled' : 'Waiting for OAuth enrollment'}</strong>
        {!result.receipts.length && <p>No committed receipts yet.</p>}
        {result.receipts.map(row => <article key={row.id}>
          <h3>{row.body}</h3>
          <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time>
          <p>Receipt <code>{row.id}</code></p>
          <p>Event <code>{row.event_id}</code></p>
        </article>)}
      </>}
    </div>
    <button disabled={!result} onClick={refresh}>Refresh receipts</button>
  </section>;
}

function chatRedirect(value) {
  const target = new URL(value);
  if (target.origin !== 'https://chatgpt.com' || target.username || target.password ||
    !/^\/(connector_platform_oauth_redirect|connector\/oauth\/[\w-]+)$/.test(target.pathname)) throw Error();
  return target.href;
}

async function reviewRequest(id) {
  const { data, error } = await supabase.rpc('parm_comet_review', { p_request: id });
  if (error || !data?.client || !data.scope || !data.event || !Number.isFinite(Date.parse(data.expires))
      || Date.parse(data.expires) <= Date.now()) throw Error();
  chatRedirect(data.callback);
  return data;
}

function ConsentRequest({ id }) {
  const [status] = useStatus();
  const [details, setDetails] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const review = await reviewRequest(id);
        if (!active) return;
        if (!status.clients.includes(review.client)) throw Error();
        const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
        if (!active) return;
        if (error || data?.redirect_url || data?.authorization_id !== id ||
            data.client?.id !== review.client || data.scope !== review.scope ||
            (data.redirect_uri && data.redirect_uri !== review.callback)) throw Error();
        setDetails({ ...data, review });
      } catch {
        if (active) setFailed(true);
      }
    }
    if (status?.clients?.length) check();
    return () => { active = false; };
  }, [id, status]);

  async function respond(allow) {
    setSending(true);
    try {
      if (allow) {
        const again = await reviewRequest(id);
        if (['client', 'scope', 'event', 'expires', 'callback'].some(k => again[k] !== details.review[k])) throw Error();
      }
      const api = supabase.auth.oauth;
      const options = { skipBrowserRedirect: true };
      const { data, error } = allow ? await api.approveAuthorization(id, options) : await api.denyAuthorization(id, options);
      if (error || !data?.redirect_url) throw Error();
      const next = new URL(chatRedirect(data.redirect_url));
      if (next.origin + next.pathname !== details.review.callback) throw Error();
      window.location.assign(next.href);
    } catch { setFailed(true); }
  }

  if (failed || (status && !status.clients?.length)) return <p role="alert">Cannot verify this client. Check the grant in Supabase before retrying. Restart from ChatGPT after enrollment.</p>;
  if (!details) return <p role="status">Checking the authorization request…</p>;
  return <>
    <p><strong>{details.client.name}</strong> requests access to your Dev account.</p>
    <p>Requested identity scopes · {details.scope || 'none'}</p>
    <p>This test permits one synthetic comet note and retries of the same event. It does not grant vault or gallery management access.</p>
    <p>Event <code>{details.review.event}</code></p>
    <p>Enrollment expires {new Date(details.review.expires).toLocaleString()}</p>
    <p>Return to <code>{details.review.callback}</code></p>
    <button disabled={sending} onClick={() => respond(false)}>Deny</button>
    <button disabled={sending} onClick={() => respond(true)}>Allow staging access</button>
  </>;
}

export function CometConsent() {
  const [params] = useSearchParams();
  const id = params.get('authorization_id');
  return <main className="comet">
    <h1>Parm AI Labs · Staging</h1>
    {id && /^[\da-f-]{36}$/i.test(id) && window.self === window.top
      ? <ConsentRequest key={id} id={id} />
      : <p role="alert">Open a valid authorization request from ChatGPT.</p>}
  </main>;
}
