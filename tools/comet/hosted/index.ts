import { handle } from './handler.mjs';
if (Deno.env.get('SUPABASE_URL') !== 'https://ctfonzhhkxsvrgrnrjpp.supabase.co') {
  throw Error('Dev only');
}
Deno.serve(req => handle(req, Deno.env.get('SUPABASE_ANON_KEY')));
