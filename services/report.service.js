import { supabaseAdmin } from '../config/supabase.js';

// ── getDashboardStats ─────────────────────────────────────────────────────────
// Single-call snapshot for the admin dashboard StatCards.
// Uses the dashboard_stats view defined in the schema.
//
export const getDashboardStats = async () => {
  const { data, error } = await supabaseAdmin
    .from('dashboard_stats')
    .select('*')
    .single();

  if (error) throw error;
  return data;
};

// ── getMonthlyRevenue ─────────────────────────────────────────────────────────
// Returns monthly revenue data for the bar chart on AdminDashboard.
// Aggregates finished orders by month for the requested year.
//
// Also returns monthly supply cost from inventory unit_cost × quantity consumed.
// Since we don't track per-order material consumption, supply cost is
// approximated from inventory unit_cost totals — a limitation you can
// refine later by adding an order_materials junction table.
//
export const getMonthlyRevenue = async ({ year } = {}) => {
  const targetYear = year || new Date().getFullYear();

  // Revenue by month — finished orders only
  const { data: revenueData, error: revenueError } = await supabaseAdmin
    .rpc('get_monthly_revenue', { target_year: targetYear });

  if (revenueError) throw revenueError;

  // Pad months with no orders so the chart always shows all 12 months
  const months = Array.from({ length: 12 }, (_, i) => {
    const month      = i + 1;
    const found      = (revenueData || []).find(r => r.month_num === month);
    const monthLabel = new Date(targetYear, i, 1)
      .toLocaleString('en-PH', { month: 'short' });

    return {
      month:         monthLabel,
      month_num:     month,
      revenue:       found ? Number(found.revenue)     : 0,
      collected:     found ? Number(found.collected)   : 0,
      pending:       found ? Number(found.pending)     : 0,
      order_count:   found ? Number(found.order_count) : 0,
    };
  });

  return { year: targetYear, months };
};

// ── getTransactions ───────────────────────────────────────────────────────────
// Paginated transaction list for the Reports page table.
// Filters: status (finished|cancelled|both), date range, stone type.
// Returns data shaped for the PDF export — 40 rows per page max.
//
export const getTransactions = async ({
  status    = 'finished',
  startDate,
  endDate,
  stoneType,
  page      = 1,
  limit     = 40,
} = {}) => {
  const offset = (page - 1) * limit;

  let query = supabaseAdmin
    .from('orders')
    .select(
      'order_number, customer_name, stone_type, texture, ' +
      'selected_size, total_price, amount_paid, balance, ' +
      'status, payment_type, is_walk_in, created_at',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  // Status filter — 'all' returns both finished and cancelled
  if (status === 'all') {
    query = query.in('status', ['finished', 'cancelled']);
  } else if (['finished', 'cancelled'].includes(status)) {
    query = query.eq('status', status);
  } else {
    const err = new Error('status must be finished, cancelled, or all');
    err.statusCode = 400;
    throw err;
  }

  // Optional date range filter
  if (startDate) {
    query = query.gte('created_at', new Date(startDate).toISOString());
  }
  if (endDate) {
    // Include the full end date by going to end of that day
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    query = query.lte('created_at', end.toISOString());
  }

  // Optional stone type filter
  if (stoneType) {
    query = query.eq('stone_type', stoneType);
  }

  const { data, error, count } = await query;
  if (error) throw error;

  // Compute report summary totals
  const summary = (data || []).reduce(
    (acc, order) => {
      acc.totalIncome    += Number(order.total_price) || 0;
      acc.totalCollected += Number(order.amount_paid) || 0;
      acc.totalPending   += Number(order.balance)     || 0;
      return acc;
    },
    { totalIncome: 0, totalCollected: 0, totalPending: 0 }
  );

  return {
    transactions: data,
    summary: {
      totalIncome:    Number(summary.totalIncome.toFixed(2)),
      totalCollected: Number(summary.totalCollected.toFixed(2)),
      totalPending:   Number(summary.totalPending.toFixed(2)),
      transactionCount: count,
    },
    total:      count,
    page,
    totalPages: Math.ceil(count / limit),
    filters:    { status, startDate, endDate, stoneType, year: undefined },
  };
};

// ── getReportSummary ──────────────────────────────────────────────────────────
// High-level totals for the report header section.
// Runs across all time unless a date range is provided.
//
export const getReportSummary = async ({ startDate, endDate } = {}) => {
  let query = supabaseAdmin
    .from('orders')
    .select('total_price, amount_paid, balance, status');

  if (startDate) query = query.gte('created_at', new Date(startDate).toISOString());
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    query = query.lte('created_at', end.toISOString());
  }

  const { data, error } = await query;
  if (error) throw error;

  const allOrders      = data || [];
  const finishedOrders = allOrders.filter(o => o.status === 'finished');
  const activeOrders   = allOrders.filter(
    o => !['finished', 'cancelled'].includes(o.status)
  );

  const sum = (arr, key) =>
    Number(arr.reduce((acc, o) => acc + (Number(o[key]) || 0), 0).toFixed(2));

  return {
    totalRevenue:     sum(finishedOrders, 'total_price'),
    totalCollected:   sum(finishedOrders, 'amount_paid'),
    pendingBalance:   sum(activeOrders,   'balance'),
    finishedCount:    finishedOrders.length,
    totalOrderCount:  allOrders.length,
    generatedAt:      new Date().toISOString(),
  };
};