
import {
  ActiveBatch,
  BatchSummary,
  BottleDetail,
  BottleList,
  BottleRow,
  DailyResponse,
  DayRow,
  HourRow,
  Kpis,
  NataParticle,
  QcSettings,
  SharedCameraStatus,
  WeekRow,
} from '../models/hector.models';

const DAILY_COUNT = 60;
const DEFAULT_BATCH = 'NATA-2026-001';

const settings: QcSettings = {
  fill_min_pct: 85,
  fill_max_pct: 100,
  nata_min_pct: 15,
  nata_max_pct: 35,
  alert_fail_pct: 10,
  updated_by: 'mock',
  updated_at: new Date().toISOString(),
  rules_text: 'Mock QC settings for dashboard testing.',
};

let activeBatchNo = DEFAULT_BATCH;

const pad = (n: number) => String(n).padStart(2, '0');

function dateAt(date: string, hour: number, minute: number, second: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, second);
}

function percent(value: number, total: number): number {
  return total ? Number((value * 100 / total).toFixed(1)) : 0;
}

function makeUuid(date: string, index: number): string {
  return `mock-${date}-${String(index + 1).padStart(3, '0')}`;
}

function makeBottle(date: string, index: number): BottleRow {
  const failed = index % 9 === 0 || index % 17 === 0;
  const fill = failed && index % 2 === 0
    ? 79 + (index % 5)
    : 88 + (index % 12);
  const nata = failed && index % 2 !== 0
    ? 9 + (index % 5)
    : 18 + (index % 15);

  const hour = 8 + Math.floor(index / 3) % 10;
  const minute = (index * 7) % 60;
  const second = (index * 11) % 60;
  const logged = dateAt(date, hour, minute, second);
  const batchNo = index % 3 === 0
    ? DEFAULT_BATCH
    : index % 3 === 1
      ? 'NATA-2026-002'
      : 'NATA-2026-003';

  return {
    uuid: makeUuid(date, index),
    id: `${batchNo}-${String(index + 1).padStart(4, '0')}`,
    batch_no: batchNo,
    track_id: index + 1,
    t: `${pad(hour)}:${pad(minute)}:${pad(second)}`,
    logged_at: logged.toISOString(),
    f: fill,
    n: nata,
    s: failed ? 'FAIL' : 'PASS',
    r: failed
      ? fill < 85 ? 'Fill level below limit' : 'Nata content below limit'
      : '',
    frames_in_zone: 12 + (index % 20),
    has_image: true,
  };
}

/** Creates 60 deterministic mock bottles for any requested date. */
export function mockBottles(date: string, batch: string | null = null): BottleRow[] {
  return Array.from({ length: DAILY_COUNT }, (_, i) => makeBottle(date, i))
    .filter((b) => !batch || b.batch_no === batch);
}

export function mockBottleDetail(uuid: string): BottleDetail | null {
  const match = /^mock-(\d{4}-\d{2}-\d{2})-(\d{3})$/.exec(uuid);
  if (!match) return null;

  const index = Number(match[2]) - 1;
  if (index < 0 || index >= DAILY_COUNT) return null;

  const row = makeBottle(match[1], index);
  const ok = row.s === 'PASS';

  const particles: NataParticle[] = [
    {
      nata_track_id: row.track_id * 10,
      x1: 110,
      y1: 150,
      x2: 155,
      y2: 205,
      area_px: 2475,
      overlap_px: 120,
      conf: 0.96,
    },
    {
      nata_track_id: row.track_id * 10 + 1,
      x1: 170,
      y1: 220,
      x2: 205,
      y2: 260,
      area_px: 1400,
      overlap_px: 80,
      conf: 0.92,
    },
  ];

  return {
    uuid: row.uuid,
    id: row.id,
    batch_no: row.batch_no,
    track_id: row.track_id,
    session_id: `mock-session-${match[1]}`,
    logged_at: row.logged_at,
    entry_frame: row.track_id * 10,
    exit_frame: row.track_id * 10 + 20,
    frames_in_zone: row.frames_in_zone,
    evidence_frame: row.track_id * 10 + 12,
    has_image: true,
    bottle_x1: 80,
    bottle_y1: 45,
    bottle_x2: 240,
    bottle_y2: 380,
    bottle_area_px: 53600,
    fill_union_px: Math.round(row.f * 500),
    nata_union_px: Math.round(row.n * 300),
    nata_boxes_count: particles.length,
    fill_pass: row.f >= settings.fill_min_pct,
    fill_hi_pass: row.f <= settings.fill_max_pct,
    nata_hi_pass: row.n <= settings.nata_max_pct,
    nata_lo_pass: row.n >= settings.nata_min_pct,
    fill_pct: row.f,
    fill_avg_pct: row.f,
    nata_pct: row.n,
    nata_avg_pct: row.n,
    overall_ok: ok,
    fail_reason: row.r || null,
    particles,
  };
}

/** Evidence SVG returned directly as a browser-renderable data URL. */
export function mockBottleImageUrl(uuid: string): string {
  const bottle = mockBottleDetail(uuid);
  if (!bottle) return '';

  const passed = bottle.overall_ok;
  const status = passed ? 'PASS' : 'FAIL';
  const statusColor = passed ? '#16a34a' : '#dc2626';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="640" height="440"
         viewBox="0 0 640 440">
      <rect width="640" height="440" fill="#eef2f7"/>
      <text x="24" y="32" font-size="17" fill="#334155"
            font-family="Arial">HECTOR QC · MOCK EVIDENCE</text>
      <rect x="245" y="75" width="150" height="290" rx="26"
            fill="#ffffff" stroke="#64748b" stroke-width="4"/>
      <rect x="285" y="45" width="70" height="45" rx="8"
            fill="#94a3b8" stroke="#64748b" stroke-width="3"/>
      <path d="M253 245 Q320 230 387 245 L387 337
               Q387 356 368 356 L272 356 Q253 356 253 337 Z"
            fill="#67e8f9" opacity=".75"/>
      <g fill="#a16207" opacity=".8">
        <circle cx="290" cy="275" r="9"/>
        <circle cx="335" cy="300" r="11"/>
        <circle cx="360" cy="260" r="8"/>
        <circle cx="305" cy="325" r="7"/>
        <circle cx="350" cy="337" r="6"/>
      </g>
      <rect x="237" y="67" width="166" height="306" rx="30"
            fill="none" stroke="${statusColor}" stroke-width="3"
            stroke-dasharray="9 5"/>
      <rect x="24" y="365" width="592" height="51" rx="8"
            fill="#ffffff"/>
      <text x="38" y="386" font-size="14" fill="#334155"
            font-family="Arial">${bottle.id}</text>
      <text x="38" y="404" font-size="12" fill="#64748b"
            font-family="Arial">Fill: ${bottle.fill_pct}% · Nata: ${bottle.nata_pct}%</text>
      <text x="598" y="397" text-anchor="end" font-size="17"
            font-weight="bold" fill="${statusColor}"
            font-family="Arial">${status}</text>
    </svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function summarize(rows: BottleRow[]): Kpis {
  const total = rows.length;
  const pass = rows.filter((r) => r.s === 'PASS').length;
  const fail = total - pass;
  return {
    total,
    pass,
    fail,
    pass_pct: percent(pass, total),
    fail_pct: percent(fail, total),
    is_alert: percent(fail, total) > settings.alert_fail_pct,
  };
}

export function mockDaily(date: string, batch: string | null): DailyResponse {
  const rows = mockBottles(date, batch);

  const hours: HourRow[] = Array.from({ length: 24 }, (_, hour) => {
    const inHour = rows.filter((r) => Number(r.t.slice(0, 2)) === hour);
    const pass = inHour.filter((r) => r.s === 'PASS').length;
    const fail = inHour.length - pass;
    const avg = (values: number[]) => values.length
      ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1))
      : null;

    return {
      hour: `${pad(hour)}:00`,
      label: `${pad(hour)}:00`,
      total: inHour.length,
      pass,
      fail,
      avg_fill: avg(inHour.map((r) => r.f)),
      avg_nata: avg(inHour.map((r) => r.n)),
      fail_pct: percent(fail, inHour.length),
      alert: percent(fail, inHour.length) > settings.alert_fail_pct,
    };
  });

  return {
    date,
    hours,
    kpis: summarize(rows),
    alert_hours: hours.filter((h) => h.alert).length,
  };
}

export function mockDays(
  batch: string | null,
  start: string,
  end: string,
): DayRow[] {
  const result: DayRow[] = [];
  const cursor = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);

  while (cursor <= last) {
    const date = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}-${pad(cursor.getDate())}`;
    const rows = mockBottles(date, batch);
    const k = summarize(rows);

    result.push({
      date,
      dow: cursor.toLocaleDateString('en-US', { weekday: 'short' }),
      total: k.total,
      pass: k.pass,
      fail: k.fail,
      pass_pct: k.pass_pct,
      fail_pct: k.fail_pct,
      alert: k.is_alert,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return result;
}

function isoWeek(dateString: string): number {
  const d = new Date(`${dateString}T12:00:00`);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1);
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

export function mockWeeks(
  batch: string | null,
  start: string,
  end: string,
): WeekRow[] {
  const days = mockDays(batch, start, end);
  const groups = new Map<string, DayRow[]>();

  for (const day of days) {
    const key = `${day.date.slice(0, 4)}-W${pad(isoWeek(day.date))}`;
    groups.set(key, [...(groups.get(key) ?? []), day]);
  }

  return [...groups.entries()].map(([label, group]) => {
    const total = group.reduce((s, d) => s + d.total, 0);
    const pass = group.reduce((s, d) => s + d.pass, 0);
    const fail = total - pass;
    return {
      label,
      iso_week: isoWeek(group[0].date),
      week_start: group[0].date,
      range_start: group[0].date,
      range_end: group[group.length - 1].date,
      total,
      pass,
      fail,
      pass_pct: percent(pass, total),
      fail_pct: percent(fail, total),
      alert_days: group.filter((d) => d.alert).length,
      days: group.length,
    };
  });
}

export function mockBottleList(
  batch: string | null,
  start: string,
  end: string,
  failOnly: boolean,
  limit = 500,
  offset = 0,
): BottleList {
  const rows: BottleRow[] = [];
  const cursor = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);

  while (cursor <= last) {
    const date = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}-${pad(cursor.getDate())}`;
    rows.push(...mockBottles(date, batch));
    cursor.setDate(cursor.getDate() + 1);
  }

  const filtered = rows
    .filter((r) => !failOnly || r.s === 'FAIL')
    .sort((a, b) => b.logged_at.localeCompare(a.logged_at));

  return {
    total_all: rows.length,
    total_fail: rows.filter((r) => r.s === 'FAIL').length,
    total: filtered.length,
    limit,
    offset,
    items: filtered.slice(offset, offset + limit),
  };
}

export function mockBatches(): BatchSummary[] {
  return [DEFAULT_BATCH, 'NATA-2026-002', 'NATA-2026-003'].map((batch_no, i) => {
    const rows = Array.from({ length: DAILY_COUNT }, (_, j) => makeBottle(
      new Date().toISOString().slice(0, 10), j,
    )).filter((r) => r.batch_no === batch_no);
    const k = summarize(rows);

    return {
      batch_no,
      is_active: batch_no === activeBatchNo,
      started_at: new Date().toISOString(),
      ended_at: null,
      total: k.total,
      pass: k.pass,
      fail: k.fail,
      pass_pct: k.pass_pct,
      fail_pct: k.fail_pct,
      first_bottle_at: rows[0]?.logged_at ?? null,
      last_bottle_at: rows[rows.length - 1]?.logged_at ?? null,
    };
  });
}

export function mockSetActiveBatch(batchNo: string): ActiveBatch {
  activeBatchNo = batchNo;
  return {
    batch_no: batchNo,
    started_at: new Date().toISOString(),
    bottle_count: 0,
  };
}

export function mockActiveBatch(): ActiveBatch {
  return {
    batch_no: activeBatchNo,
    started_at: new Date().toISOString(),
    bottle_count: DAILY_COUNT,
  };
}

export function mockSettings(): QcSettings {
  return { ...settings };
}

export function mockSaveSettings(value: QcSettings): QcSettings {
  Object.assign(settings, value);
  return mockSettings();
}

export function mockCameraStatus(): SharedCameraStatus[] {
  return [
    {
      device_key: 'basler:0',
      source_type: 'basler',
      device_index: 0,
      serial_number: 'MOCK-CAMERA-001',
      model: 'Mock Basler Camera',
      state: 'free',
      owner_app: null,
      purpose: 'Mock inspection camera',
      owner_host: 'localhost',
      owner_pid: null,
      acquired_at: null,
      heartbeat_at: new Date().toISOString(),
      released_at: new Date().toISOString(),
      heartbeat_age_s: 0,
    },
  ];
}
