process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import 'dotenv/config';
import app from './app.js';
import { supabaseAdmin } from './config/supabase.js';

const PORT = process.env.PORT || 5000;

async function start() {
  // ── Verify Supabase connectivity before accepting traffic ──────────────────
  // A simple ping against the settings table (always has 1 row)
  const { error } = await supabaseAdmin
    .from('settings')
    .select('id')
    .eq('id', 1)
    .single();

  if (error) {
    console.error('❌  Supabase connection failed:', error.message);
    console.error('    Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env');
    process.exit(1);    // Don't start the server with a broken DB connection
  }

  app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════╗
║   Double Seven API — Running         ║
╠══════════════════════════════════════╣
║   Port : ${PORT}                         ║
║   Env  : ${process.env.NODE_ENV?.padEnd(10)}               ║
║   DB   : ✓ Supabase connected        ║
╚══════════════════════════════════════╝
    `);
  });
}

start();