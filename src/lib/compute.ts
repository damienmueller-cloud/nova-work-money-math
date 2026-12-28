export type BreakdownRow = {
  label: string;
  value: number;
  format: 'currency' | 'number' | 'percent' | 'months' | 'hours' | 'days';
};

export type ComputeResult = {
  primary: number;
  format: 'currency' | 'number' | 'percent' | 'months' | 'hours' | 'days';
  breakdown?: BreakdownRow[];
  error?: string;
};

export type ComputeFn = (v: Record<string, number>) => ComputeResult;

function safeDiv(n: number, d: number): number | null {
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return null;
  return n / d;
}

export const computeMap: Record<string, ComputeFn> = {
  'day-rate-from-salary': (v) => {
    const rate = safeDiv(v.salary, v.days);
    if (rate === null) return { primary: 0, format: 'currency', error: 'Enter a positive number of billable days.' };
    return {
      primary: rate,
      format: 'currency',
      breakdown: [
        { label: 'Annual target', value: v.salary, format: 'currency' },
        { label: 'Billable days', value: v.days, format: 'days' },
      ],
    };
  },

  'hourly-to-project-fee': (v) => {
    const base = v.hourly * v.hours;
    const fee = base * (1 + v.contingency / 100);
    return {
      primary: fee,
      format: 'currency',
      breakdown: [
        { label: 'Base (rate × hours)', value: base, format: 'currency' },
        { label: 'Contingency amount', value: fee - base, format: 'currency' },
      ],
    };
  },

  'platform-fee-cut': (v) => {
    const fee = v.gross * (v.feePercent / 100);
    const net = v.gross - fee;
    return {
      primary: net,
      format: 'currency',
      breakdown: [
        { label: 'Platform fee', value: fee, format: 'currency' },
        { label: 'Fee %', value: v.feePercent, format: 'percent' },
      ],
    };
  },

  'take-home-simple-percent': (v) => {
    const take = v.gross * (1 - v.rate / 100);
    const tax = v.gross - take;
    return {
      primary: take,
      format: 'currency',
      breakdown: [
        { label: 'Estimated tax / withholding', value: tax, format: 'currency' },
        { label: 'Effective rate used', value: v.rate, format: 'percent' },
      ],
    };
  },

  'break-even-hourly': (v) => {
    const rate = safeDiv(v.costs, v.hours);
    if (rate === null) return { primary: 0, format: 'currency', error: 'Enter billable hours greater than zero.' };
    return {
      primary: rate,
      format: 'currency',
      breakdown: [
        { label: 'Monthly costs', value: v.costs, format: 'currency' },
        { label: 'Billable hours', value: v.hours, format: 'hours' },
      ],
    };
  },

  'runway-months': (v) => {
    const months = safeDiv(v.savings, v.burn);
    if (months === null) return { primary: 0, format: 'months', error: 'Enter a positive monthly burn.' };
    return {
      primary: months,
      format: 'months',
      breakdown: [
        { label: 'Cash available', value: v.savings, format: 'currency' },
        { label: 'Monthly burn', value: v.burn, format: 'currency' },
      ],
    };
  },

  'invoice-late-fee': (v) => {
    const fee = v.amount * (v.annualRate / 100) * (v.days / 365);
    return {
      primary: fee,
      format: 'currency',
      breakdown: [
        { label: 'Invoice + fee', value: v.amount + fee, format: 'currency' },
        { label: 'Days overdue', value: v.days, format: 'days' },
      ],
    };
  },

  'effective-hourly-after-unpaid-admin': (v) => {
    const earnings = v.rate * v.billable;
    const totalHours = v.billable + v.admin;
    const effective = safeDiv(earnings, totalHours);
    if (effective === null) return { primary: 0, format: 'currency', error: 'Enter some hours worked.' };
    return {
      primary: effective,
      format: 'currency',
      breakdown: [
        { label: 'Gross from billable work', value: earnings, format: 'currency' },
        { label: 'Total hours (billable + admin)', value: totalHours, format: 'hours' },
      ],
    };
  },

  'raise-needed-to-keep-net': (v) => {
    const net = v.gross * (1 - v.oldRate / 100);
    const denom = 1 - v.newRate / 100;
    if (denom <= 0) return { primary: 0, format: 'currency', error: 'New tax rate must be under 100%.' };
    const newGross = net / denom;
    return {
      primary: newGross,
      format: 'currency',
      breakdown: [
        { label: 'Current net (illustrative)', value: net, format: 'currency' },
        { label: 'Gross increase needed', value: newGross - v.gross, format: 'currency' },
      ],
    };
  },

  'savings-rate': (v) => {
    if (v.income <= 0) return { primary: 0, format: 'percent', error: 'Income must be greater than zero.' };
    const saved = v.income - v.expenses;
    const rate = (saved / v.income) * 100;
    return {
      primary: rate,
      format: 'percent',
      breakdown: [
        { label: 'Amount saved', value: saved, format: 'currency' },
        { label: 'Expenses', value: v.expenses, format: 'currency' },
      ],
    };
  },

  'side-hustle-hourly-value': (v) => {
    const profit = v.revenue - v.costs;
    const perHour = safeDiv(profit, v.hours);
    if (perHour === null) return { primary: 0, format: 'currency', error: 'Enter hours greater than zero.' };
    return {
      primary: perHour,
      format: 'currency',
      breakdown: [
        { label: 'Net profit', value: profit, format: 'currency' },
        { label: 'Hours invested', value: v.hours, format: 'hours' },
      ],
    };
  },

  'gst-add-remove': (v) => {
    const add = v.mode >= 0.5;
    if (add) {
      const withGst = v.amount * 1.1;
      return {
        primary: withGst,
        format: 'currency',
        breakdown: [
          { label: 'GST (10%)', value: withGst - v.amount, format: 'currency' },
          { label: 'Ex-GST', value: v.amount, format: 'currency' },
        ],
      };
    }
    const exGst = v.amount / 1.1;
    return {
      primary: exGst,
      format: 'currency',
      breakdown: [
        { label: 'GST component', value: v.amount - exGst, format: 'currency' },
        { label: 'GST-inclusive', value: v.amount, format: 'currency' },
      ],
    };
  },

  'currency-markup-on-quote': (v) => {
    const converted = v.base * v.fx;
    const quoted = converted * (1 + v.markup / 100);
    return {
      primary: quoted,
      format: 'number',
      breakdown: [
        { label: 'After FX (no markup)', value: converted, format: 'number' },
        { label: 'Markup amount', value: quoted - converted, format: 'number' },
      ],
    };
  },

  'weekly-hours-to-hit-income-goal': (v) => {
    const monthlyHours = safeDiv(v.goal, v.rate);
    if (monthlyHours === null) return { primary: 0, format: 'hours', error: 'Hourly rate must be greater than zero.' };
    const weekly = safeDiv(monthlyHours, v.weeks);
    if (weekly === null) return { primary: 0, format: 'hours', error: 'Working weeks must be greater than zero.' };
    return {
      primary: weekly,
      format: 'hours',
      breakdown: [
        { label: 'Hours needed per month', value: monthlyHours, format: 'hours' },
        { label: 'At rate', value: v.rate, format: 'currency' },
      ],
    };
  },

  'contractor-vs-employee-gross-rough': (v) => {
    const target = v.salary * (1 + v.overhead / 100);
    const day = safeDiv(target, v.days);
    if (day === null) return { primary: 0, format: 'currency', error: 'Enter billable days greater than zero.' };
    return {
      primary: day,
      format: 'currency',
      breakdown: [
        { label: 'Annual contractor target', value: target, format: 'currency' },
        { label: 'Rough annual equivalent', value: target, format: 'currency' },
        { label: 'Overhead buffer', value: v.overhead, format: 'percent' },
      ],
    };
  },

  'retainer-to-hourly-equivalent': (v) => {
    const hourly = safeDiv(v.retainer, v.hours);
    if (hourly === null) return { primary: 0, format: 'currency', error: 'Enter expected hours greater than zero.' };
    return {
      primary: hourly,
      format: 'currency',
      breakdown: [
        { label: 'Monthly retainer', value: v.retainer, format: 'currency' },
        { label: 'Expected hours', value: v.hours, format: 'hours' },
      ],
    };
  },

  'profit-margin-on-job': (v) => {
    if (v.revenue <= 0) return { primary: 0, format: 'percent', error: 'Revenue must be greater than zero.' };
    const profit = v.revenue - v.costs;
    const margin = (profit / v.revenue) * 100;
    return {
      primary: margin,
      format: 'percent',
      breakdown: [
        { label: 'Profit', value: profit, format: 'currency' },
        { label: 'Direct costs', value: v.costs, format: 'currency' },
      ],
    };
  },

  'listed-rate-after-platform-fee': (v) => {
    const denom = 1 - v.feePercent / 100;
    if (denom <= 0) return { primary: 0, format: 'currency', error: 'Platform fee must be under 100%.' };
    if (v.target <= 0) return { primary: 0, format: 'currency', error: 'Enter a positive target amount.' };
    const listed = v.target / denom;
    const fee = listed - v.target;
    return {
      primary: listed,
      format: 'currency',
      breakdown: [
        { label: 'Platform keeps', value: fee, format: 'currency' },
        { label: 'You receive (target)', value: v.target, format: 'currency' },
      ],
    };
  },

  'payment-terms-cash-gap': (v) => {
    const gap = v.monthlyBilling * (v.termsDays / 30);
    return {
      primary: gap,
      format: 'currency',
      breakdown: [
        { label: 'Monthly billing', value: v.monthlyBilling, format: 'currency' },
        { label: 'Terms (days)', value: v.termsDays, format: 'days' },
      ],
    };
  },

  'annual-income-from-weekly-hours': (v) => {
    const weekly = v.hours * v.rate;
    const annual = weekly * v.weeks;
    return {
      primary: annual,
      format: 'currency',
      breakdown: [
        { label: 'Weekly gross', value: weekly, format: 'currency' },
        { label: 'Working weeks', value: v.weeks, format: 'number' },
      ],
    };
  },

  'discount-hit-on-fee': (v) => {
    const discounted = v.fee * (1 - v.discount / 100);
    const givenAway = v.fee - discounted;
    return {
      primary: discounted,
      format: 'currency',
      breakdown: [
        { label: 'Revenue given away', value: givenAway, format: 'currency' },
        { label: 'Discount applied', value: v.discount, format: 'percent' },
      ],
    };
  },

  'invoice-tax-set-aside': (v) => {
    const aside = v.invoice * (v.rate / 100);
    const keep = v.invoice - aside;
    return {
      primary: aside,
      format: 'currency',
      breakdown: [
        { label: 'Left after set-aside', value: keep, format: 'currency' },
        { label: 'Set-aside rate', value: v.rate, format: 'percent' },
      ],
    };
  },

  'hours-freed-by-rate-raise': (v) => {
    const oldHours = safeDiv(v.goal, v.oldRate);
    const newHours = safeDiv(v.goal, v.newRate);
    if (oldHours === null || newHours === null) {
      return { primary: 0, format: 'hours', error: 'Rates and income goal must be greater than zero.' };
    }
    const freed = oldHours - newHours;
    return {
      primary: freed,
      format: 'hours',
      breakdown: [
        { label: 'Hours at old rate', value: oldHours, format: 'hours' },
        { label: 'Hours at new rate', value: newHours, format: 'hours' },
      ],
    };
  },

  'monthly-to-hourly-rate': (v) => {
    const rate = safeDiv(v.monthly, v.hours);
    if (rate === null) return { primary: 0, format: 'currency', error: 'Enter billable hours greater than zero.' };
    return {
      primary: rate,
      format: 'currency',
      breakdown: [
        { label: 'Monthly goal', value: v.monthly, format: 'currency' },
        { label: 'Billable hours', value: v.hours, format: 'hours' },
      ],
    };
  },

  'tax-set-aside-percent': (v) => {
    const aside = v.gross * (v.percent / 100);
    const keep = v.gross - aside;
    return {
      primary: aside,
      format: 'currency',
      breakdown: [
        { label: 'Left after set-aside', value: keep, format: 'currency' },
        { label: 'Set-aside rate', value: v.percent, format: 'percent' },
      ],
    };
  },

  'net-30-cash-cost': (v) => {
    const cost = v.amount * (v.rate / 100) * (v.days / 365);
    return {
      primary: cost,
      format: 'currency',
      breakdown: [
        { label: 'Invoice amount', value: v.amount, format: 'currency' },
        { label: 'Days delayed', value: v.days, format: 'days' },
      ],
    };
  },

  'vacation-buffer-day-rate': (v) => {
    if (!(v.leaveDays < v.billableDays)) {
      return { primary: 0, format: 'currency', error: 'Leave days must be less than billable days if no leave.' };
    }
    const working = v.billableDays - v.leaveDays;
    const rate = safeDiv(v.income, working);
    if (rate === null) return { primary: 0, format: 'currency', error: 'Enter a positive number of working days after leave.' };
    return {
      primary: rate,
      format: 'currency',
      breakdown: [
        { label: 'Working days after leave', value: working, format: 'days' },
        { label: 'Unpaid leave days', value: v.leaveDays, format: 'days' },
      ],
    };
  },

  'client-concentration-risk': (v) => {
    if (v.total <= 0) return { primary: 0, format: 'percent', error: 'Total revenue must be greater than zero.' };
    const pct = (100 * v.top) / v.total;
    return {
      primary: pct,
      format: 'percent',
      breakdown: [
        { label: 'Top client revenue', value: v.top, format: 'currency' },
        { label: 'Total revenue', value: v.total, format: 'currency' },
      ],
    };
  },
  'hourly-from-day-rate': (v) => {
    const rate = safeDiv(v.dayRate, v.hours);
    if (rate === null) return { primary: 0, format: 'currency', error: 'Enter hours in a billable day greater than zero.' };
    return {
      primary: rate,
      format: 'currency',
      breakdown: [
        { label: 'Day rate', value: v.dayRate, format: 'currency' },
        { label: 'Hours per day', value: v.hours, format: 'hours' },
      ],
    };
  },

  'billable-utilization': (v) => {
    if (v.total <= 0) return { primary: 0, format: 'percent', error: 'Total hours must be greater than zero.' };
    const pct = (100 * v.billable) / v.total;
    return {
      primary: pct,
      format: 'percent',
      breakdown: [
        { label: 'Billable hours', value: v.billable, format: 'hours' },
        { label: 'Total hours', value: v.total, format: 'hours' },
      ],
    };
  },

  'subcontractor-markup': (v) => {
    const price = v.cost * (1 + v.markup / 100);
    const margin = price - v.cost;
    return {
      primary: price,
      format: 'currency',
      breakdown: [
        { label: 'Your margin', value: margin, format: 'currency' },
        { label: 'Markup applied', value: v.markup, format: 'percent' },
      ],
    };
  },

  'breakeven-projects-per-month': (v) => {
    const n = safeDiv(v.costs, v.avgFee);
    if (n === null) return { primary: 0, format: 'number', error: 'Average project fee must be greater than zero.' };
    return {
      primary: n,
      format: 'number',
      breakdown: [
        { label: 'Monthly costs', value: v.costs, format: 'currency' },
        { label: 'Average project fee', value: v.avgFee, format: 'currency' },
      ],
    };
  },

  'scope-creep-hours-cost': (v) => {
    const cost = v.hours * v.rate;
    return {
      primary: cost,
      format: 'currency',
      breakdown: [
        { label: 'Extra hours', value: v.hours, format: 'hours' },
        { label: 'Hourly rate', value: v.rate, format: 'currency' },
      ],
    };
  },

  'rush-rate-premium': (v) => {
    const rate = v.base * (1 + v.premium / 100);
    const extra = rate - v.base;
    return {
      primary: rate,
      format: 'currency',
      breakdown: [
        { label: 'Premium amount', value: extra, format: 'currency' },
        { label: 'Premium %', value: v.premium, format: 'percent' },
      ],
    };
  },

  'proposal-expected-value': (v) => {
    const ev = v.fee * (v.winRate / 100);
    const perHour = v.hours > 0 ? ev / v.hours : 0;
    return {
      primary: ev,
      format: 'currency',
      breakdown: [
        { label: 'Expected $/proposal-hour', value: perHour, format: 'currency' },
        { label: 'Hours pitching', value: v.hours, format: 'hours' },
        { label: 'Win rate used', value: v.winRate, format: 'percent' },
      ],
    };
  },

  'overhead-loaded-hourly': (v) => {
    const load = safeDiv(v.overhead, v.hours);
    if (load === null) return { primary: 0, format: 'currency', error: 'Enter billable hours greater than zero.' };
    const rate = v.base + load;
    return {
      primary: rate,
      format: 'currency',
      breakdown: [
        { label: 'Overhead per hour', value: load, format: 'currency' },
        { label: 'Base rate', value: v.base, format: 'currency' },
      ],
    };
  },

  'annual-from-day-rate': (v) => {
    const income = v.dayRate * v.days;
    return {
      primary: income,
      format: 'currency',
      breakdown: [
        { label: 'Day rate', value: v.dayRate, format: 'currency' },
        { label: 'Billable days', value: v.days, format: 'days' },
      ],
    };
  },

  'deposit-cash-cover': (v) => {
    if (v.fee <= 0) return { primary: 0, format: 'percent', error: 'Project fee must be greater than zero.' };
    const pct = (100 * v.costs) / v.fee;
    return {
      primary: pct,
      format: 'percent',
      breakdown: [
        { label: 'Dollar deposit to cover costs', value: v.costs, format: 'currency' },
        { label: 'Project fee', value: v.fee, format: 'currency' },
      ],
    };
  },

  'raise-vs-client-loss': (v) => {
    const r = v.raise / 100;
    if (r < 0) return { primary: 0, format: 'percent', error: 'Enter a rate rise of zero or more.' };
    const loss = (100 * r) / (1 + r);
    const newRate = v.rate * (1 + r);
    return {
      primary: loss,
      format: 'percent',
      breakdown: [
        { label: 'New hourly rate', value: newRate, format: 'currency' },
        { label: 'Rate rise', value: v.raise, format: 'percent' },
      ],
    };
  },

  'emergency-fund-target': (v) => {
    const target = v.essentials * v.months;
    const gap = Math.max(0, target - v.saved);
    const covered = safeDiv(v.saved, v.essentials);
    return {
      primary: target,
      format: 'currency',
      breakdown: [
        { label: 'Gap to target', value: gap, format: 'currency' },
        { label: 'Months covered now', value: covered ?? 0, format: 'months' },
      ],
    };
  },

  'tool-subscription-payback': (v) => {
    const value = v.hoursSaved * v.hourly;
    const net = value - v.cost;
    const breakEven = safeDiv(v.cost, v.hourly);
    return {
      primary: net,
      format: 'currency',
      breakdown: [
        { label: 'Value of time saved', value, format: 'currency' },
        { label: 'Hours needed to break even', value: breakEven ?? 0, format: 'hours' },
      ],
    };
  },

  'side-hustle-goal-weeks': (v) => {
    const weekly = v.hourly * v.hoursPerWeek;
    const weeks = safeDiv(v.goal, weekly);
    if (weeks === null || weeks < 0) return { primary: 0, format: 'number', error: 'Enter net earnings and weekly hours above zero.' };
    return {
      primary: weeks,
      format: 'number',
      breakdown: [
        { label: 'Weekly net earnings', value: weekly, format: 'currency' },
        { label: 'Total hours needed', value: safeDiv(v.goal, v.hourly) ?? 0, format: 'hours' },
      ],
    };
  },

  'travel-time-cost': (v) => {
    const timeCost = v.hours * v.hourly;
    const runCost = v.km * v.perKm;
    return {
      primary: timeCost + runCost,
      format: 'currency',
      breakdown: [
        { label: 'Time cost', value: timeCost, format: 'currency' },
        { label: 'Vehicle running cost', value: runCost, format: 'currency' },
      ],
    };
  },

  'quote-with-contingency': (v) => {
    const b = v.buffer / 100;
    if (b < 0) return { primary: 0, format: 'currency', error: 'Enter a buffer of zero or more.' };
    const amount = v.base * b;
    return {
      primary: v.base + amount,
      format: 'currency',
      breakdown: [
        { label: 'Buffer amount', value: amount, format: 'currency' },
        { label: 'Base quote', value: v.base, format: 'currency' },
      ],
    };
  },

  'late-payment-hourly-hit': (v) => {
    const total = v.hours + v.chaseHours;
    const actual = safeDiv(v.invoice, total);
    if (actual === null) return { primary: 0, format: 'currency', error: 'Enter hours worked above zero.' };
    const onTime = safeDiv(v.invoice, v.hours) ?? 0;
    return {
      primary: actual,
      format: 'currency',
      breakdown: [
        { label: 'Rate if paid on time', value: onTime, format: 'currency' },
        { label: 'Rate lost to chasing', value: Math.max(0, onTime - actual), format: 'currency' },
      ],
    };
  },

  'weekly-budget-from-income': (v) => {
    const saved = v.income * (v.saving / 100);
    const monthly = v.income - v.fixed - saved;
    const weekly = (monthly * 12) / 52;
    return {
      primary: weekly,
      format: 'currency',
      breakdown: [
        { label: 'Monthly left to spend', value: monthly, format: 'currency' },
        { label: 'Monthly savings', value: saved, format: 'currency' },
      ],
    };
  },

  'unpaid-meeting-cost': (v) => {
    const hours = v.meetings * v.length;
    const monthly = hours * v.hourly;
    return {
      primary: monthly,
      format: 'currency',
      breakdown: [
        { label: 'Unbilled hours per month', value: hours, format: 'hours' },
        { label: 'Cost per year', value: monthly * 12, format: 'currency' },
      ],
    };
  },

  'price-per-word-from-hourly': (v) => {
    const perWord = safeDiv(v.hourly, v.wph);
    if (perWord === null) return { primary: 0, format: 'currency', error: 'Enter words per hour above zero.' };
    return {
      primary: perWord,
      format: 'currency',
      breakdown: [
        { label: 'Fee for this job', value: perWord * v.words, format: 'currency' },
        { label: 'Hours for this job', value: v.words / v.wph, format: 'hours' },
      ],
    };
  },

  'equipment-cost-per-billable-hour': (v) => {
    const perHour = safeDiv(v.cost, v.years * v.hoursPerYear);
    if (perHour === null) return { primary: 0, format: 'currency', error: 'Enter a useful life and billable hours above zero.' };
    return {
      primary: perHour,
      format: 'currency',
      breakdown: [
        { label: 'Cost per year', value: v.cost / v.years, format: 'currency' },
        { label: 'Total billable hours over life', value: v.years * v.hoursPerYear, format: 'hours' },
      ],
    };
  },

  'extra-revisions-cost': (v) => {
    const hours = v.rounds * v.hoursPerRound;
    return {
      primary: hours * v.hourly,
      format: 'currency',
      breakdown: [
        { label: 'Extra hours', value: hours, format: 'hours' },
        { label: 'Cost per round', value: v.hoursPerRound * v.hourly, format: 'currency' },
      ],
    };
  },

  'pay-yourself-monthly': (v) => {
    const share = (v.tax + v.buffer) / 100;
    if (share > 1) return { primary: 0, format: 'currency', error: 'Tax and buffer together cannot exceed 100%.' };
    const profit = v.revenue - v.expenses;
    const pay = Math.max(0, profit) * (1 - share);
    return {
      primary: pay,
      format: 'currency',
      breakdown: [
        { label: 'Monthly profit', value: profit, format: 'currency' },
        { label: 'Set aside for tax', value: Math.max(0, profit) * (v.tax / 100), format: 'currency' },
        { label: 'Kept as buffer', value: Math.max(0, profit) * (v.buffer / 100), format: 'currency' },
      ],
    };
  },

  'rate-increase-annual-gain': (v) => {
    const pct = safeDiv(v.newRate - v.oldRate, v.oldRate);
    if (pct === null) return { primary: 0, format: 'currency', error: 'Enter a current rate above zero.' };
    const gain = (v.newRate - v.oldRate) * v.hoursPerYear;
    return {
      primary: gain,
      format: 'currency',
      breakdown: [
        { label: 'Rate increase', value: pct * 100, format: 'percent' },
        { label: 'Extra per month', value: gain / 12, format: 'currency' },
      ],
    };
  },

  'early-payment-discount-cost': (v) => {
    const days = v.netDays - v.discountDays;
    if (days <= 0 || v.discount >= 100) return { primary: 0, format: 'percent', error: 'Normal terms must be longer than the discount window, and the discount under 100%.' };
    const annual = (v.discount / (100 - v.discount)) * (365 / days) * 100;
    return {
      primary: annual,
      format: 'percent',
      breakdown: [
        { label: 'Discount given on this invoice', value: v.invoice * (v.discount / 100), format: 'currency' },
        { label: 'Paid this many days sooner', value: days, format: 'days' },
      ],
    };
  },

  'clients-needed-for-income-goal': (v) => {
    const raw = safeDiv(v.goal, v.perClient);
    if (raw === null) return { primary: 0, format: 'number', error: 'Enter an average fee per client above zero.' };
    const clients = Math.ceil(raw);
    return {
      primary: clients,
      format: 'number',
      breakdown: [
        { label: 'Monthly income at that many clients', value: clients * v.perClient, format: 'currency' },
        { label: 'New clients needed per year to replace churn', value: Math.ceil(clients * (v.churn / 100)), format: 'number' },
      ],
    };
  },

  'vehicle-cost-per-job': (v) => {
    const running = v.distance * v.costPerKm;
    const time = v.driveHours * v.hourly;
    return {
      primary: running + time,
      format: 'currency',
      breakdown: [
        { label: 'Vehicle running cost', value: running, format: 'currency' },
        { label: 'Value of drive time', value: time, format: 'currency' },
      ],
    };
  },

  'bundle-package-price': (v) => {
    const full = v.unitPrice * v.units;
    const price = full * (1 - v.discount / 100);
    const per = safeDiv(price, v.units);
    if (per === null) return { primary: 0, format: 'currency', error: 'Enter at least one session.' };
    return {
      primary: price,
      format: 'currency',
      breakdown: [
        { label: 'Effective price per session', value: per, format: 'currency' },
        { label: 'Client saves', value: full - price, format: 'currency' },
      ],
    };
  },

  'late-cancellation-fee': (v) => {
    const pctFee = v.booking * (v.feePercent / 100);
    return {
      primary: pctFee + v.sunkCosts,
      format: 'currency',
      breakdown: [
        { label: 'Percentage fee', value: pctFee, format: 'currency' },
        { label: 'Costs already spent', value: v.sunkCosts, format: 'currency' },
      ],
    };
  },

  'handmade-product-price': (v) => {
    const cost = safeDiv(v.materials + v.hours * v.hourly, v.units);
    if (cost === null) return { primary: 0, format: 'currency', error: 'Enter at least one item in the batch.' };
    const price = cost * (1 + v.margin / 100);
    return {
      primary: price,
      format: 'currency',
      breakdown: [
        { label: 'Cost per item (materials + time)', value: cost, format: 'currency' },
        { label: 'Profit per item', value: price - cost, format: 'currency' },
      ],
    };
  },

  'international-payment-fee-loss': (v) => {
    const lost = v.amount * (v.fxMargin / 100) + v.fixedFee;
    const pct = safeDiv(lost, v.amount);
    return {
      primary: v.amount - lost,
      format: 'currency',
      breakdown: [
        { label: 'Total lost to fees', value: lost, format: 'currency' },
        { label: 'Lost as % of payment', value: (pct ?? 0) * 100, format: 'percent' },
      ],
    
  'weekend-work-premium': (v) => {
    const normal = v.hours * v.hourly;
    const price = normal * (1 + v.premium / 100);
    return {
      primary: price,
      format: 'currency',
      breakdown: [
        { label: 'At normal rate', value: normal, format: 'currency' },
        { label: 'Extra from premium', value: price - normal, format: 'currency' },
      ],
    };
  },

  'quote-win-rate-needed': (v) => {
    const jobs = safeDiv(v.goal, v.avgJob);
    const quotes = jobs === null ? null : safeDiv(jobs, v.winRate / 100);
    if (jobs === null || quotes === null) return { primary: 0, format: 'number', error: 'Enter a job value and win rate above zero.' };
    return {
      primary: quotes,
      format: 'number',
      breakdown: [{ label: 'Jobs you need to win', value: jobs, format: 'number' }],
    };
  },

  'unpaid-quote-time-cost': (v) => {
    const lostHours = v.quotes * (1 - v.winRate / 100) * v.hoursEach;
    return {
      primary: lostHours * v.hourly,
      format: 'currency',
      breakdown: [{ label: 'Hours spent on lost quotes', value: lostHours, format: 'number' }],
    };
  },

  'side-hustle-profit-after-costs': (v) => {
    const profit = v.revenue - v.revenue * (v.feePercent / 100) - v.costs;
    return {
      primary: profit,
      format: 'currency',
      breakdown: [{ label: 'Profit per hour worked', value: safeDiv(profit, v.hours) ?? 0, format: 'currency' }],
    };
  },
};
  },
  'minimum-project-fee': (v) => {
    const hours = v.setupHours + v.minHours;
    return {
      primary: hours * v.hourly,
      format: 'currency',
      breakdown: [{ label: 'Total hours covered', value: hours, format: 'number' }],
    };
  },

  'revision-round-cost': (v) => {
    const hours = v.hoursPerRound * v.rounds;
    return {
      primary: hours * v.hourly,
      format: 'currency',
      breakdown: [{ label: 'Extra hours', value: hours, format: 'number' }],
    };
  },

  'monthly-expense-cover-hours': (v) => {
    const raw = safeDiv(v.expenses, v.hourly);
    if (raw === null) return { primary: 0, format: 'number', error: 'Enter an hourly rate above zero.' };
    const hrs = Math.ceil(raw);
    return {
      primary: hrs,
      format: 'number',
      breakdown: [{ label: 'Hours per week (approx.)', value: Math.ceil(hrs / 4.33), format: 'number' }],
    };
  },

  'client-lifetime-value': (v) => {
    const rev = v.monthlyFee * v.months;
    return {
      primary: rev,
      format: 'currency',
      breakdown: [{ label: 'Estimated profit per client', value: rev * (v.margin / 100), format: 'currency' }],
    };
  },

  'hourly-rate-after-unpaid-hours': (v) => {
    const total = v.paidHours + v.unpaidHours;
    const real = safeDiv(v.fee, total);
    if (real === null) return { primary: 0, format: 'currency', error: 'Enter some hours above zero.' };
    return {
      primary: real,
      format: 'currency',
      breakdown: [{ label: 'Planned hourly rate', value: v.paidHours > 0 ? v.fee / v.paidHours : 0, format: 'currency' }],
    };
  },

  'monthly-income-from-day-rate': (v) => ({
    primary: v.dayRate * v.days,
    format: 'currency',
    breakdown: [{ label: 'Yearly equivalent (12 months)', value: v.dayRate * v.days * 12, format: 'currency' }],
  }),

  'invoice-total-with-late-fees': (v) => {
    const fee = v.invoice * (v.rate / 100) * v.months;
    return {
      primary: v.invoice + fee,
      format: 'currency',
      breakdown: [{ label: 'Late fees', value: fee, format: 'currency' }],
    };
  },

  'days-off-income-cost': (v) => ({
    primary: v.dayRate * v.daysOff,
    format: 'currency',
    breakdown: [{ label: 'Weeks of work (5-day weeks)', value: v.daysOff / 5, format: 'number' }],
  }),

  'market-stall-profit-per-day': (v) => {
    const profit = v.sales - v.sales * (v.cogs / 100) - v.stallFee;
    return {
      primary: profit,
      format: 'currency',
      breakdown: [{ label: 'Profit per hour worked', value: v.hours > 0 ? profit / v.hours : 0, format: 'currency' }],
    };
  },

  'gig-delivery-net-per-hour': (v) => {
    const vehicle = v.km * v.costPerKm;
    const net = safeDiv(v.gross - vehicle, v.hours);
    if (net === null) return { primary: 0, format: 'currency', error: 'Enter hours above zero.' };
    return {
      primary: net,
      format: 'currency',
      breakdown: [{ label: 'Vehicle cost', value: vehicle, format: 'currency' }],
    };
  },

  'retainer-churn-income-loss': (v) => ({
    primary: v.fee * v.lost * v.months,
    format: 'currency',
    breakdown: [{ label: 'Lost income per month', value: v.fee * v.lost, format: 'currency' }],
  }),

  'startup-cost-payback-hours': (v) => {
    const raw = safeDiv(v.startup, v.netHourly);
    if (raw === null) return { primary: 0, format: 'number', error: 'Enter a net profit per hour above zero.' };
    const hrs = Math.ceil(raw);
    return {
      primary: hrs,
      format: 'number',
      breakdown: [{ label: 'Weeks at your weekly hours', value: v.hoursPerWeek > 0 ? Math.ceil(hrs / v.hoursPerWeek) : 0, format: 'number' }],
    };
  },

  'client-acquisition-payback': (v) => {
    const raw = safeDiv(v.cost, v.monthly);
    if (raw === null) return { primary: 0, format: 'number', error: 'Enter monthly profit above zero.' };
    return { primary: Math.ceil(raw), format: 'number' };
  },

  'rate-for-target-margin': (v) => {
    const rate = v.cost / (1 - v.margin / 100);
    return { primary: rate, format: 'currency', breakdown: [{ label: 'Profit per hour', value: rate - v.cost, format: 'currency' }] };
  },

  'sales-needed-for-profit-goal': (v) => {
    const raw = safeDiv(v.goal + v.fixed, v.perSale);
    if (raw === null) return { primary: 0, format: 'number', error: 'Enter profit per sale above zero.' };
    return { primary: Math.ceil(raw), format: 'number' };
  },

  'non-billable-time-cost': (v) => {
    const un = Math.max(0, v.total - v.billable);
    return { primary: un * v.rate, format: 'currency', breakdown: [{ label: 'Unbilled share of week (%)', value: v.total > 0 ? (un / v.total) * 100 : 0, format: 'number' }] };
  },

  'payment-plan-installment': (v) => {
    const n = Math.max(1, Math.floor(v.installments));
    const deposit = v.total * (v.depositPercent / 100);
    return {
      primary: (v.total - deposit) / n,
      format: 'currency',
      breakdown: [
        { label: 'Deposit', value: deposit, format: 'currency' },
        { label: 'Remaining balance', value: v.total - deposit, format: 'currency' },
      ],
    };
  },

  'owner-pay-monthly-transfer': (v) => {
    const tax = v.annual * (v.taxPercent / 100);
    const buffer = v.annual * (v.bufferPercent / 100);
    return {
      primary: (v.annual - tax - buffer) / 12,
      format: 'currency',
      breakdown: [
        { label: 'Annual tax set-aside', value: tax, format: 'currency' },
        { label: 'Annual buffer', value: buffer, format: 'currency' },
      ],
    };
  },

  'price-increase-max-client-loss': (v) => {
    const r = v.raisePercent / 100;
    const pct = (100 * r) / (1 + r);
    return {
      primary: pct,
      format: 'percent',
      breakdown: [{ label: 'Clients you could lose', value: (v.clients * pct) / 100, format: 'number' }],
    };
  },

  'referral-discount-net-value': (v) => {
    const first = v.firstJob * (1 - v.discountPercent / 100);
    return {
      primary: first + v.repeatJobs * v.firstJob,
      format: 'currency',
      breakdown: [
        { label: 'Discount given', value: v.firstJob - first, format: 'currency' },
        { label: 'First job after discount', value: first, format: 'currency' },
      ],
    };
  },

  'markup-to-selling-price': (v) => {
    const price = v.cost * (1 + v.markupPercent / 100);
    const margin = price > 0 ? ((price - v.cost) / price) * 100 : 0;
    return {
      primary: price,
      format: 'currency',
      breakdown: [
        { label: 'Markup amount', value: price - v.cost, format: 'currency' },
        { label: 'Equivalent margin (%)', value: margin, format: 'percent' },
      ],
    };
  },

  'retainer-unused-hours': (v) => {
    const unused = Math.max(0, v.included - v.used);
    const overage = Math.max(0, v.used - v.included);
    const hourly = safeDiv(v.fee, v.included) ?? 0;
    return {
      primary: unused,
      format: 'hours',
      breakdown: [
        { label: 'Value of unused hours', value: unused * hourly, format: 'currency' },
        { label: 'Overage hours', value: overage, format: 'hours' },
        { label: 'Retainer hourly equivalent', value: hourly, format: 'currency' },
      ],
    };
  },

  'commission-net-after-sale': (v) => {
    const commission = v.sale * (v.commissionPercent / 100);
    return {
      primary: v.sale - commission,
      format: 'currency',
      breakdown: [{ label: 'Commission', value: commission, format: 'currency' }],
    };
  },

  'billable-days-in-year': (v) => {
    const gross = v.weeks * v.daysPerWeek;
    const days = Math.max(0, gross - v.daysOff);
    return {
      primary: days,
      format: 'days',
      breakdown: [
        { label: 'Working days before leave', value: gross, format: 'days' },
        { label: 'Leave and holidays', value: v.daysOff, format: 'days' },
      ],
    };
  },

  'project-hours-from-budget': (v) => {
    const hours = safeDiv(v.budget, v.hourly);
    if (hours === null) return { primary: 0, format: 'hours', error: 'Enter a positive hourly rate.' };
    return {
      primary: hours,
      format: 'hours',
      breakdown: [
        { label: 'Client budget', value: v.budget, format: 'currency' },
        { label: 'Hourly rate', value: v.hourly, format: 'currency' },
      ],
    };
  },

  'deposit-balance-remaining': (v) => {
    const deposit = v.fee * (v.depositPercent / 100);
    const balance = Math.max(0, v.fee - deposit);
    return {
      primary: balance,
      format: 'currency',
      breakdown: [
        { label: 'Deposit amount', value: deposit, format: 'currency' },
        { label: 'Project fee', value: v.fee, format: 'currency' },
      ],
    };
  },

  'materials-with-waste': (v) => {
    const buy = v.quantity * (1 + v.wastePercent / 100);
    return {
      primary: buy,
      format: 'number',
      breakdown: [
        { label: 'Waste quantity', value: buy - v.quantity, format: 'number' },
        { label: 'Materials cost', value: buy * v.unitCost, format: 'currency' },
      ],
    };
  },

  'partial-payment-balance': (v) => {
    const balance = Math.max(0, v.invoice - v.paid);
    const overpaid = Math.max(0, v.paid - v.invoice);
    return {
      primary: balance,
      format: 'currency',
      breakdown: [
        { label: 'Amount already paid', value: v.paid, format: 'currency' },
        { label: 'Overpayment', value: overpaid, format: 'currency' },
      ],
    };
  },
};
