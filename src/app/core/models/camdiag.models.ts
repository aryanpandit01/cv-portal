/**
 * Shapes of the Camera Diagnostics API (camera_diagnostics/app/schemas.py).
 * Same contract as the API's own React dashboard (dashboard/src/api/types.ts).
 */

export type Source = 'webcam' | 'basler';
export type DiagStatus = 'PASS' | 'WARN' | 'FAIL';

/** Check names as sent in REQUESTS. Brightness comes back as `exposure`. */
export type CheckName = 'focus' | 'brightness' | 'contrast' | 'contamination' | 'calibration' | 'stability';
/** Module keys in RESPONSES (`report.modules.*`). */
export type ModuleKey = 'focus' | 'exposure' | 'contrast' | 'contamination' | 'calibration' | 'stability';

export const CHECK_TO_MODULE: Record<CheckName, ModuleKey> = {
  focus: 'focus',
  brightness: 'exposure',
  contrast: 'contrast',
  contamination: 'contamination',
  calibration: 'calibration',
  stability: 'stability',
};
export const MODULE_LABEL: Record<string, string> = {
  focus: 'Focus',
  exposure: 'Brightness',
  contrast: 'Contrast',
  contamination: 'Contamination',
  calibration: 'Calibration',
  stability: 'Stability',
};
export const MODULE_ORDER: ModuleKey[] = ['focus', 'exposure', 'contrast', 'contamination', 'calibration', 'stability'];
/** config.yaml enabled_checks default = everything except calibration. */
export const SERVER_DEFAULT_CHECKS: CheckName[] = ['focus', 'brightness', 'contrast', 'contamination', 'stability'];

export type GoldenKind = 'histogram' | 'flat-field' | 'calibration' | 'focus-thresholds' | 'all';

export interface CameraOptions {
  source: Source;
  index: number;
  basler_rotation?: number | null;
  basler_exposure?: number | null;
  warmup_frames?: number;
  warmup_seconds?: number;
}

export interface ModuleResult {
  status: DiagStatus | 'SKIPPED';
  details?: Record<string, unknown>;
  [metric: string]: unknown;
}
export interface Composite {
  score: number;
  status: DiagStatus;
  module_statuses?: Record<string, DiagStatus>;
  module_scores?: Record<string, number>;
  weights?: Record<string, number>;
}
export interface Report {
  timestamp_utc: string;
  composite: Composite;
  modules: Record<string, ModuleResult>;
  calibration_skipped?: { skipped: boolean; reason: string };
  [k: string]: unknown;
}
export interface FrameRef {
  encoding: 'path' | 'base64';
  value: string | null;
}

export interface RunChecksRequest extends CameraOptions {
  checks?: CheckName[] | null;
  num_frames?: number;
  use_golden?: boolean;
  frame_encoding?: 'path' | 'base64';
}
export interface RunChecksResponse {
  report_id: string;
  report: Report;
  frame: FrameRef;
  warnings: string[];
}

export interface GoldenCalibrateRequest extends CameraOptions {
  kind: GoldenKind;
  num_frames?: number;
  save_samples?: boolean;
}
export interface GoldenCalibrateResponse {
  kind: string;
  saved_paths: Record<string, string>;
  stats: Record<string, unknown>;
  warnings: string[];
  skipped?: { skipped?: boolean; reason: string } | null;
  frames_captured?: number | null;
}
export interface GoldenSessionStartRequest extends CameraOptions {
  kind: GoldenKind;
  max_frames: number;
  save_samples?: boolean;
}
export interface GoldenSessionStartResponse {
  session_id: string;
  kind: string;
  max_frames: number;
  chessboard_detection: boolean;
  chessboard_size?: number[] | null;
  idle_timeout_s: number;
  camera_info: Record<string, unknown>;
}
export interface GoldenSessionPreviewResponse {
  session_id: string;
  captured: number;
  max_frames: number;
  chessboard_found: boolean | null;
  frame: { encoding: string; mime: string; value: string };
}
export interface GoldenSessionCaptureResponse {
  session_id: string;
  captured: number;
  max_frames: number;
  max_reached: boolean;
  chessboard_found: boolean | null;
  warnings: string[];
}
export interface GoldenFileStatus {
  exists: boolean;
  path?: string;
  updated_utc?: string;
  low_view_diversity?: boolean;
  view_span_ratio?: number;
  reprojection_error?: number;
  read_error?: string;
}
export interface GoldenStatusResponse {
  histogram: GoldenFileStatus;
  flat_field: GoldenFileStatus;
  focus_thresholds: GoldenFileStatus;
  calibration: GoldenFileStatus;
}

export interface ReportListItem {
  id: string;
  timestamp_utc?: string | null;
  composite_score?: number | null;
  composite_status?: DiagStatus | null;
  read_error?: string | null;
}
export interface ReportListResponse {
  items: ReportListItem[];
  page: number;
  page_size: number;
  total: number;
}
export interface ReportDetailResponse {
  id: string;
  report: Report;
  frame_base64?: string | null;
}

/** Who holds a camera: this API, or another app via the shared camera status. */
export interface InUseBy {
  app: string | null; // camdiag-api | hector-inspection
  label: string | null;
  purpose: string | null;
  host: string | null;
  since: string | null;
}
export interface WebcamDevice {
  index: number;
  in_use: boolean;
  in_use_by?: InUseBy | null;
  width?: number;
  height?: number;
}
export interface BaslerDevice {
  index: number;
  model?: string;
  serial_number?: string;
  in_use: boolean;
  in_use_by?: InUseBy | null;
}
export interface CamerasResponse {
  webcam: { devices: WebcamDevice[]; errors: unknown[] };
  basler: { available: boolean; devices: BaslerDevice[]; error: string | null };
}
export interface HealthResponse {
  status: string;
  config_path: string | null;
  config_loaded: boolean;
  config_error: string | null;
  pypylon_available: boolean;
  shared_camera_status?: { enabled: boolean; reason?: string } | null;
  database?: { enabled: boolean; reason?: string } | null;
}

export interface LiveStreamConfig extends CameraOptions {
  checks?: CheckName[] | null;
  max_frames: number;
  calibration_interval: number;
  use_golden: boolean;
  detailed: boolean;
}
export interface LiveFrameMessage {
  type: 'frame';
  frame_index: number;
  detailed: boolean;
  results: Record<string, ModuleResult>;
  composite: Partial<Composite> & { score: number; status: DiagStatus };
  warnings: string[];
}
export type LiveMessage =
  | LiveFrameMessage
  | { type: 'ack'; action: string; paused?: boolean; detailed?: boolean }
  | { type: 'saved'; frame_index: number; status: DiagStatus; report_id: string; image_path?: string }
  | { type: 'info'; frame_index: number; lines: string[] }
  | { type: 'error'; action?: string; error: string }
  | { type: 'stopped'; reason: string; frames_sent: number }
  | { type?: undefined; error: string }; // rejected before streaming (4400 / 4409)
