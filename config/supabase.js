import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

// ── Validation ───────────────────────────────────────────────────────────────
// Fail fast at startup — never let the server boot with missing credentials.
const required = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

// ── Anon Client ───────────────────────────────────────────────────────────────
// Uses the public anon key. Respects Row-Level Security (RLS) policies.
// Use this when: verifying a user's JWT, or making queries
// where RLS should apply (i.e. most reads that the user triggers).
export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY,
  {
    auth: {
      autoRefreshToken: false,   // Backend doesn't need token refresh
      persistSession: false,     // No session storage on server
      detectSessionInUrl: false,
    },
  }
);

// ── Service Role Client ───────────────────────────────────────────────────────
// Uses the service role key. BYPASSES all RLS policies.
// Use this when:
//   - Writing to tables on behalf of a user (order creation, receipt upload)
//   - Admin operations that cross RLS boundaries
//   - Syncing auth.users to profiles on registration
//   - Uploading files to Storage
//
// ⚠️  NEVER expose this client or its key to the frontend.
// ⚠️  NEVER use this for reads where RLS should be enforced.
export const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  }
);