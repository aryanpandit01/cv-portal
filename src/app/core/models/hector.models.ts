/** Shapes returned by the Hector API (hector_api/app/queries.py). */

export interface QcSettings {
  fill_min_pct: number;
  fill_max_pct: number;
  nata_min_pct: number;
  nata_max_pct: number;
  alert_fail_pct: number;
  updated_by?: string | null;
  updated_at?: string | null;
  rules_text?: string;
}

export interface BatchSummary {
  batch_no: string;
  is_active: boolean;
  started_at: string | null;
  ended_at: string | null;
  total: number;
  pass: number;
  fail: number;
  pass_pct: number;
  fail_pct: number;
  first_bottle_at: string | null;
  last_bottle_at: string | null;
}

export interface ActiveBatch {
  batch_no?: string;
  started_at?: string;
  bottle_count?: number;
}

export interface Kpis {
  total: number;
  pass: number;
  fail: number;
  pass_pct: number;
  fail_pct: number;
  is_alert: boolean;
}

export interface HourRow {
  hour: string;
  label: string;
  total: number;
  pass: number;
  fail: number;
  avg_fill: number | null;
  avg_nata: number | null;
  fail_pct: number;
  alert: boolean;
}

export interface DailyResponse {
  date: string;
  hours: HourRow[];
  kpis: Kpis;
  alert_hours: number;
}

export interface DayRow {
  date: string;
  dow: string;
  total: number;
  pass: number;
  fail: number;
  pass_pct: number;
  fail_pct: number;
  alert: boolean;
}

export interface WeekRow {
  label: string;
  iso_week: number;
  week_start: string;
  range_start: string;
  range_end: string;
  total: number;
  pass: number;
  fail: number;
  pass_pct: number;
  fail_pct: number;
  alert_days: number;
  days: number;
}

/** One row of the per-bottle log. Field names match the original component. */
export interface BottleRow {
  uuid: string;
  id: string; // BATCH-001-0042
  batch_no: string;
  track_id: number;
  t: string; // HH:MM:SS
  logged_at: string;
  f: number; // fill %
  n: number; // nata %
  s: 'PASS' | 'FAIL';
  r: string; // fail reason ('' when passed)
  frames_in_zone: number | null;
  has_image: boolean;
}

export interface BottleList {
  total_all: number;
  total_fail: number;
  total: number;
  limit: number;
  offset: number;
  items: BottleRow[];
}

export interface NataParticle {
  nata_track_id: number | null;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  area_px: number;
  overlap_px: number;
  conf: number | null;
}

export interface BottleDetail {
  uuid: string;
  id: string;
  batch_no: string;
  track_id: number;
  session_id: string;
  logged_at: string;
  entry_frame: number | null;
  exit_frame: number;
  frames_in_zone: number | null;
  evidence_frame: number | null;
  has_image: boolean;
  bottle_x1: number | null;
  bottle_y1: number | null;
  bottle_x2: number | null;
  bottle_y2: number | null;
  bottle_area_px: number | null;
  fill_union_px: number | null;
  nata_union_px: number | null;
  nata_boxes_count: number | null;
  fill_pass: boolean;
  fill_hi_pass: boolean;
  nata_hi_pass: boolean;
  nata_lo_pass: boolean;
  fill_pct: number;
  fill_avg_pct: number | null;
  nata_pct: number;
  nata_avg_pct: number | null;
  overall_ok: boolean;
  fail_reason: string | null;
  particles: NataParticle[];
}

/** shared.v_camera_status row (written by BOTH applications). */
export interface SharedCameraStatus {
  device_key: string; // basler:0
  source_type: 'basler' | 'webcam';
  device_index: number;
  serial_number: string | null;
  model: string | null;
  state: 'in_use' | 'stale' | 'free';
  owner_app: string | null; // hector-inspection | camdiag-api
  purpose: string | null;
  owner_host: string | null;
  owner_pid: number | null;
  acquired_at: string | null;
  heartbeat_at: string | null;
  released_at: string | null;
  heartbeat_age_s: number | null;
}

export const APP_LABELS: Record<string, string> = {
  'hector-inspection': 'Hector inspection',
  'camdiag-api': 'Camera diagnostics',
};
