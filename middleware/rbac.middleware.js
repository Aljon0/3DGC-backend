// ── requireActive ─────────────────────────────────────────────────────────────
// Blocks banned users from all API access.
// Must run AFTER verifyToken (needs req.user).
//
// Why a separate middleware instead of checking inside verifyToken?
// Single responsibility. verifyToken proves identity. requireActive
// enforces account standing. They can be swapped or extended independently.
//
export const requireActive = (req, res, next) => {
    if (!req.user) {
      // Guard against being called before verifyToken
      return res.status(500).json({ error: 'verifyToken must run before requireActive' });
    }
  
    if (req.user.status === 'banned') {
      return res.status(403).json({
        error: 'Account suspended',
        hint:  'Contact support if you believe this is an error',
      });
    }
  
    next();
  };
  
  // ── requireAdmin ──────────────────────────────────────────────────────────────
  // Blocks non-admin users from admin-only routes.
  // Must run AFTER verifyToken and requireActive.
  //
  export const requireAdmin = (req, res, next) => {
    if (!req.user) {
      return res.status(500).json({ error: 'verifyToken must run before requireAdmin' });
    }
  
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        error: 'Admin access required',
        hint:  'This endpoint is restricted to admin users',
      });
    }
  
    next();
  };