import * as ReportService from '../services/report.service.js';

// ── GET /api/reports/dashboard ────────────────────────────────────────────────
// StatCard data — new, processing, finished order counts + revenue totals.
//
export const getDashboardStats = async (req, res, next) => {
  try {
    const stats = await ReportService.getDashboardStats();
    res.status(200).json({ stats });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/reports/monthly-revenue ─────────────────────────────────────────
// Bar chart data for AdminDashboard.
// Query params: year (default: current year)
//
export const getMonthlyRevenue = async (req, res, next) => {
  try {
    const year = parseInt(req.query.year) || new Date().getFullYear();

    if (year < 2000 || year > 2100) {
      return res.status(400).json({ error: 'Invalid year parameter' });
    }

    const data = await ReportService.getMonthlyRevenue({ year });
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
};

// ── GET /api/reports/transactions ─────────────────────────────────────────────
// Paginated transaction list for ReportsPage table + PDF export.
//
// Query params:
//   status     — finished | cancelled | all (default: finished)
//   startDate  — ISO date string e.g. 2024-01-01
//   endDate    — ISO date string e.g. 2024-12-31
//   stoneType  — filter by stone type
//   page       — default 1
//   limit      — default 40, max 100
//
export const getTransactions = async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 40);

    const result = await ReportService.getTransactions({
      status:    req.query.status    || 'finished',
      startDate: req.query.startDate || undefined,
      endDate:   req.query.endDate   || undefined,
      stoneType: req.query.stoneType || undefined,
      page,
      limit,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

// ── GET /api/reports/summary ───────────────────────────────────────────────────
// High-level totals for report header.
// Query params: startDate, endDate (both optional)
//
export const getReportSummary = async (req, res, next) => {
  try {
    const summary = await ReportService.getReportSummary({
      startDate: req.query.startDate || undefined,
      endDate:   req.query.endDate   || undefined,
    });

    res.status(200).json({ summary });
  } catch (err) {
    next(err);
  }
};