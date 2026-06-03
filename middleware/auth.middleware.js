import { supabase, supabaseAdmin } from '../config/supabase.js';

export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Missing or malformed Authorization header',
        hint:  'Expected format: Authorization: Bearer <token>',
      });
    }

    const token = authHeader.split(' ')[1];

    // Verify token with Supabase Auth
    const { data: { user: authUser }, error: authError } =
      await supabase.auth.getUser(token);

    console.log('Auth check:', { authError: authError?.message, userId: authUser?.id });

    if (authError || !authUser) {
      return res.status(401).json({
        error: 'Invalid or expired token',
        hint:  'Re-authenticate and retry with a fresh token',
      });
    }

    // Try to load profile
    let { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, name, email, role, status, avatar_url')
      .eq('id', authUser.id)
      .single();

    // ── Auto-create profile if missing ────────────────────────────────────
    // Handles the case where email confirmation happened but sync was never called
    if (profileError || !profile) {
      const name  = authUser.user_metadata?.name || authUser.email.split('@')[0];
      const email = authUser.email;
    
      // Check if profile exists first — profileError could be a network error
      // not necessarily a "not found" error
      const { data: checkExisting } = await supabaseAdmin
        .from('profiles')
        .select('id, name, email, role, status, avatar_url')
        .eq('id', authUser.id)
        .single();
    
      if (checkExisting) {
        // Profile exists — just use it, don't overwrite anything
        profile = checkExisting;
      } else {
        // Genuinely new — insert with customer role
        const { data: newProfile, error: createError } = await supabaseAdmin
          .from('profiles')
          .insert({
            id:     authUser.id,
            name,
            email,
            role:   'customer',
            status: 'active',
          })
          .select('id, name, email, role, status, avatar_url')
          .single();
    
        if (createError || !newProfile) {
          console.error('Failed to auto-create profile:', createError?.message);
          return res.status(403).json({
            error: 'Could not initialize user profile',
            hint:  'Try logging out and logging in again',
          });
        }
    
        profile = newProfile;
        console.log('Auto-created profile for:', email);
      }
    }

    // Block banned users
    if (profile.status === 'banned') {
      return res.status(403).json({ error: 'Account suspended' });
    }

    req.user  = profile;
    req.token = token;

    next();
  } catch (err) {
    next(err);
  }
};