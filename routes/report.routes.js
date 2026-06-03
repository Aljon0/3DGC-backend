import { Router } from 'express';
import { verifyToken }                 from '../middleware/auth.middleware.js';
import { requireActive, requireAdmin } from '../middleware/rbac.middleware.js';
import * as ReportController           from '../controllers/report.controller.js';

const router = Router();

// All report routes are admin only
const guard = [verifyToken, requireActive, requireAdmin];

// Dashboard StatCards
router.get('/dashboard',        ...guard, ReportController.getDashboardStats);

// Bar chart — monthly revenue vs supply cost
router.get('/monthly-revenue',  ...guard, ReportController.getMonthlyRevenue);

// Transaction table + PDF export data
router.get('/transactions',     ...guard, ReportController.getTransactions);

// Report header summary totals
router.get('/summary',          ...guard, ReportController.getReportSummary);

export default router;