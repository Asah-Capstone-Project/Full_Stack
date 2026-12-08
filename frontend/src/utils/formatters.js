export const WITA_TIMEZONE = 'Asia/Makassar';

export const DASHBOARD_PERIOD_PRESETS = [
  { key: '7d', label: '7 Hari Terakhir', days: 7 },
  { key: '14d', label: '14 Hari Terakhir', days: 14 },
  { key: '30d', label: '30 Hari Terakhir', days: 30 },
  { key: 'custom', label: 'Rentang Kustom', days: null },
];

export function toSafeNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatInteger(value) {
  const num = toSafeNumber(value);
  if (num === null) {
    return '—';
  }
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.round(num));
}

export function formatDecimal(value, maxFractionDigits = 1) {
  const num = toSafeNumber(value);
  if (num === null) {
    return '—';
  }
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(num);
}

export function formatPercent(value, maxFractionDigits = 1) {
  const num = toSafeNumber(value);
  if (num === null) {
    return '—';
  }
  return `${formatDecimal(num, maxFractionDigits)}%`;
}

export function formatRupiah(value) {
  const num = toSafeNumber(value);
  if (num === null) {
    return '—';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function getTodayWitaIso() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: WITA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  return `${year}-${month}-${day}`;
}

export function addDaysIso(isoDate, deltaDays) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return utc.toISOString().slice(0, 10);
}

export function getDaysBetweenIso(dateFrom, dateTo) {
  if (!dateFrom || !dateTo) {
    return 0;
  }
  const [y1, m1, d1] = dateFrom.split('-').map(Number);
  const [y2, m2, d2] = dateTo.split('-').map(Number);
  const start = Date.UTC(y1, m1 - 1, d1);
  const end = Date.UTC(y2, m2 - 1, d2);
  return Math.round((end - start) / 86400000) + 1;
}

function parseIsoDateWita(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') {
    return null;
  }
  const parsed = new Date(`${isoDate}T00:00:00+08:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatFullDateWita(dateInput = new Date()) {
  const dateObj =
    typeof dateInput === 'string' ? parseIsoDateWita(dateInput) : dateInput;
  if (!dateObj || Number.isNaN(dateObj.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: WITA_TIMEZONE,
  }).format(dateObj);
}

export function formatShortWeekdayDateWita(dateInput = new Date()) {
  const dateObj =
    typeof dateInput === 'string' ? parseIsoDateWita(dateInput) : dateInput;
  if (!dateObj || Number.isNaN(dateObj.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: WITA_TIMEZONE,
  }).format(dateObj);
}

export function formatShortDateWita(isoDate) {
  const dateObj = parseIsoDateWita(isoDate);
  if (!dateObj) {
    return isoDate || '—';
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: WITA_TIMEZONE,
  }).format(dateObj);
}

export function formatCompactDateRange(dateFrom, dateTo) {
  const start = parseIsoDateWita(dateFrom);
  const end = parseIsoDateWita(dateTo);
  if (!start || !end) {
    return '';
  }

  const sameYear = dateFrom.slice(0, 4) === dateTo.slice(0, 4);
  const sameMonth = sameYear && dateFrom.slice(5, 7) === dateTo.slice(5, 7);

  if (sameMonth) {
    const startDay = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      timeZone: WITA_TIMEZONE,
    }).format(start);
    const endFull = formatShortDateWita(dateTo);
    return `${startDay} – ${endFull}`;
  }

  if (sameYear) {
    const startPart = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      timeZone: WITA_TIMEZONE,
    }).format(start);
    return `${startPart} – ${formatShortDateWita(dateTo)}`;
  }

  return `${formatShortDateWita(dateFrom)} – ${formatShortDateWita(dateTo)}`;
}

export function formatChartAxisDate(isoDate, totalPoints = 7) {
  const dateObj = parseIsoDateWita(isoDate);
  if (!dateObj) {
    return isoDate || '';
  }

  if (totalPoints <= 10) {
    const weekday = new Intl.DateTimeFormat('id-ID', {
      weekday: 'short',
      timeZone: WITA_TIMEZONE,
    }).format(dateObj);
    const day = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      timeZone: WITA_TIMEZONE,
    }).format(dateObj);
    return `${weekday} (${day})`;
  }

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    timeZone: WITA_TIMEZONE,
  }).format(dateObj);
}

export function formatTimeWita(isoTimestamp) {
  if (!isoTimestamp) {
    return null;
  }
  const dateObj = new Date(isoTimestamp);
  if (Number.isNaN(dateObj.getTime())) {
    return null;
  }
  const timeStr = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: WITA_TIMEZONE,
  }).format(dateObj);
  return `${timeStr} WITA`;
}

export function formatDateTimeWita(isoTimestamp) {
  if (!isoTimestamp) {
    return '—';
  }
  const dateObj = new Date(isoTimestamp);
  if (Number.isNaN(dateObj.getTime())) {
    return '—';
  }
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: WITA_TIMEZONE,
  }).format(dateObj);
  return `${formatted} WITA`;
}
