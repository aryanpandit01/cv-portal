import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { Subscription, interval } from 'rxjs';

import {
  CamerasResponse,
  CheckName,
  DiagStatus,
  GoldenCalibrateResponse,
  GoldenKind,
  GoldenStatusResponse,
  HealthResponse,
  InUseBy,
  LiveFrameMessage,
  LiveMessage,
  MODULE_LABEL,
  MODULE_ORDER,
  ModuleResult,
  Report,
  ReportListItem,
  RunChecksResponse,
  SERVER_DEFAULT_CHECKS,
  Source,
} from '../../../core/models/camdiag.models';
import { CamdiagApiService, LiveStreamHandle } from '../../../core/services/camdiag-api.service';
import { apiErrorMessage } from '../../../core/services/hector-api.service';

interface CameraOption {
  label: string;
  value: string;
}

interface DeviceOption {
  label: string;
  value: number;
  inUseBy: InUseBy | null;
}

interface DiagnosticChecks {
  focus: boolean;
  brightness: boolean;
  contrast: boolean;
  contamination: boolean;
  calibration: boolean;
  stability: boolean;
}

/** One row of the reports list (shape kept from the original component). */
interface DiagnosticReport {
  time: string;
  score: number | null;
  status: DiagStatus | 'ERROR';
  id: string;
}

/** The report currently opened in the Reports tab. */
interface OpenReport extends DiagnosticReport {
  report: Report;
  frameSrc: string | null;
  warnings: string[];
}

interface MetricRow {
  label: string;
  value: string;
}

interface ModuleView {
  key: string;
  label: string;
  status: string;
  metrics: MetricRow[];
  grid: { title: string; cols: number; cells: { text: string; level: number }[] } | null;
  flags: string[];
  weight: number | null;
  score: number | null;
}

interface GoldenCard {
  key: keyof GoldenStatusResponse;
  title: string;
  present: boolean;
  lines: string[];
  path: string;
  warn: boolean;
}

interface Notice {
  kind: 'error' | 'success' | 'info' | 'warning';
  text: string;
}

/** Friendly labels / units for report metrics (anything else is humanised). */
const METRIC_LABELS: Record<string, [string, string]> = {
  laplacian_var: ['Laplacian variance', ''],
  tenengrad: ['Tenengrad', ''],
  tilt_ratio: ['Tilt ratio', ''],
  mean_intensity: ['Mean intensity', ''],
  clip_low_pct: ['Clipped low', '%'],
  clip_high_pct: ['Clipped high', '%'],
  hist_correlation: ['Histogram correlation', ''],
  rms_contrast: ['RMS contrast', ''],
  michelson_contrast: ['Michelson contrast', ''],
  uniformity_cv: ['Uniformity CV', ''],
  flat_field_diff: ['Flat-field diff', ''],
  num_blobs: ['Blobs', ''],
  fov_pct_affected: ['FOV affected', '%'],
  static_defect_pct: ['Static defects', '%'],
  reprojection_error: ['Reprojection error', ' px'],
  focal_drift_pct: ['Focal drift', '%'],
  principal_point_drift_px: ['Principal point drift', ' px'],
  temporal_std_mean: ['Temporal std (mean)', ''],
  num_frames: ['Frames', ''],
};
const FLAG_TEXT: Record<string, string> = {
  possible_content_confound: 'Low tilt ratio may be scene content, not lens tilt',
  likely_reference_mismatch: 'Very high FOV affected: golden flat-field probably does not match this scene',
  baseline_low_diversity: 'Calibration baseline has low view diversity',
};

@Component({
  selector: 'app-camera-diagnostics',
  templateUrl: './camera-diagnostics.component.html',
  styleUrls: ['./camera-diagnostics.component.scss'],
})
export class CameraDiagnosticsComponent implements OnInit, OnDestroy {
  /** true when shown inside the Hector dashboard tab (hides the page header). */
  @Input() embedded = false;

  // =========================
  // TAB
  // =========================
  activeTabIndex = 0;
  readonly TAB_REPORTS = 4;

  // =========================
  // API / CAMERA STATE
  // =========================
  health: HealthResponse | null = null;
  apiReachable: boolean | null = null;
  notice: Notice | null = null;

  source: Source = 'basler';
  device = 0;

  sourceOptions: CameraOption[] = [
    { label: 'Basler', value: 'basler' },
    { label: 'Webcam', value: 'webcam' },
  ];
  deviceOptions: DeviceOption[] = [];
  private camerasResp: CamerasResponse | null = null;
  loadingDevices = false;

  showAdvanced = true;
  warmupFrames = 5;
  warmupSeconds = 1.5;
  framesToCapture = 10;

  // =========================
  // DIAGNOSTIC CHECKS
  // =========================
  checks: DiagnosticChecks = this.defaultChecks();
  useGoldenReferences = true;
  runningChecks = false;

  // =========================
  // TEST IMAGE
  // =========================
  selectedFiles: File[] = [];
  analyzing = false;

  // =========================
  // LIVE
  // =========================
  showLiveAdvanced = true;
  liveMaxFrames = 0;
  liveCalibrationInterval = 0;
  detailedMetrics = true;
  liveRunning = false;
  livePaused = false;
  liveFrame: LiveFrameMessage | null = null;
  liveModules: { key: string; label: string; status: string; summary: string }[] = [];
  liveLog: string[] = [];
  private live: LiveStreamHandle | null = null;
  private liveSub?: Subscription;

  // =========================
  // GOLDEN REFERENCES
  // =========================
  showGoldenAdvanced = false;
  goldenCaptureKinds: CameraOption[] = [
    { label: 'Histogram', value: 'histogram' },
    { label: 'Flat-field', value: 'flat-field' },
    { label: 'Focus thresholds', value: 'focus-thresholds' },
    { label: 'Calibration', value: 'calibration' },
    { label: 'All (hist + flat + calibration)', value: 'all' },
  ];
  goldenWizardKind: GoldenKind = 'calibration';
  goldenWizardFrames = 10;
  goldenBurstKind: GoldenKind = 'histogram';
  goldenBurstFrames = 10;
  saveGoldenRawSamples = true;

  goldenWizardRunning = false;
  goldenBurstRunning = false;
  goldenCards: GoldenCard[] = [];
  goldenResult: { title: string; lines: string[]; ok: boolean } | null = null;

  wizardSessionId: string | null = null;
  wizardCaptured = 0;
  wizardMax = 0;
  wizardPreview: string | null = null;
  wizardChessboard: boolean | null = null;
  wizardBusy = false;
  private previewSub?: Subscription;

  // =========================
  // REPORTS
  // =========================
  totalReports = 0;
  reportsPage = 0; // 0-based in the UI, 1-based in the API
  reportsPageSize = 10;
  reportPageSizeOptions = [
    { label: '10', value: 10 },
    { label: '20', value: 20 },
    { label: '50', value: 50 },
  ];
  reports: DiagnosticReport[] = [];
  loadingReports = false;
  selectedReport: OpenReport | null = null;
  reportModules: ModuleView[] = [];
  showContaminationBlocks = true;
  imageSize = { w: 0, h: 0 };

  private subs = new Subscription();
  private devicesPoll?: Subscription;

  constructor(private api: CamdiagApiService) {}

  ngOnInit(): void {
    this.checkHealth();
    this.refreshDevices();
    this.refreshGoldenReferences();
    this.refreshReports();
    // keep "in use by Hector inspection" current
    this.devicesPoll = interval(10000).subscribe(() => {
      if (!this.liveRunning && !this.wizardSessionId) this.refreshDevices(true);
    });
  }

  ngOnDestroy(): void {
    this.stopLiveStream();
    if (this.wizardSessionId) this.api.goldenSessionCancel(this.wizardSessionId).subscribe({ error: () => {} });
    this.previewSub?.unsubscribe();
    this.devicesPoll?.unsubscribe();
    this.subs.unsubscribe();
  }

  // =========================
  // HEALTH / DEVICES
  // =========================
  checkHealth(): void {
    this.api.health().subscribe({
      next: (h) => {
        this.health = h;
        this.apiReachable = true;
      },
      error: () => {
        this.health = null;
        this.apiReachable = false;
      },
    });
  }

  refreshDevices(silent = false): void {
    if (!silent) this.loadingDevices = true;
    this.api.cameras().subscribe({
      next: (c) => {
        this.camerasResp = c;
        this.loadingDevices = false;
        this.buildDeviceOptions();
      },
      error: (err) => {
        this.loadingDevices = false;
        if (!silent) this.showNotice('error', apiErrorMessage(err, 'Could not list cameras'));
      },
    });
  }

  onSourceChange(): void {
    this.buildDeviceOptions();
  }

  private buildDeviceOptions(): void {
    const c = this.camerasResp;
    if (!c) return;
    if (this.source === 'basler') {
      this.deviceOptions = c.basler.devices.map((d) => ({
        label: `Basler ${d.index}${d.model ? ' · ' + d.model : ''}${d.serial_number ? ' · SN ' + d.serial_number : ''}`,
        value: d.index,
        inUseBy: d.in_use_by ?? (d.in_use ? this.unknownHolder() : null),
      }));
    } else {
      this.deviceOptions = c.webcam.devices.map((d) => ({
        label: `Webcam ${d.index}${d.width ? ` · ${d.width}×${d.height}` : ''}`,
        value: d.index,
        inUseBy: d.in_use_by ?? (d.in_use ? this.unknownHolder() : null),
      }));
    }
    if (!this.deviceOptions.some((d) => d.value === this.device)) {
      this.device = this.deviceOptions.length ? this.deviceOptions[0].value : 0;
    }
  }

  private unknownHolder(): InUseBy {
    return { app: null, label: 'another session', purpose: null, host: null, since: null };
  }

  /** Tags shown next to the device picker (replaces the old hard-coded "Cam 0: free"). */
  get deviceStatusTags(): { label: string; severity: string; title: string }[] {
    if (!this.deviceOptions.length) {
      const err = this.source === 'basler' ? this.camerasResp?.basler.error : null;
      return [{ label: err ? `No Basler camera (${err})` : 'No camera found', severity: 'warning', title: err ?? '' }];
    }
    return this.deviceOptions.map((d) => ({
      label: `Cam ${d.value}: ${d.inUseBy ? 'in use · ' + (d.inUseBy.label ?? d.inUseBy.app) : 'free'}`,
      severity: d.inUseBy ? (d.inUseBy.app === 'hector-inspection' ? 'info' : 'warning') : 'success',
      title: d.inUseBy
        ? `${d.inUseBy.label ?? ''} ${d.inUseBy.purpose ? '(' + d.inUseBy.purpose + ')' : ''}` +
          `${d.inUseBy.host ? ' on ' + d.inUseBy.host : ''}${d.inUseBy.since ? ' since ' + new Date(d.inUseBy.since).toLocaleTimeString() : ''}`
        : 'Available',
    }));
  }

  /** Holder of the selected camera when it is another application (not us). */
  get selectedBusyBy(): InUseBy | null {
    const d = this.deviceOptions.find((x) => x.value === this.device);
    return d?.inUseBy ?? null;
  }

  get selectedBusyText(): string {
    const b = this.selectedBusyBy;
    if (!b) return '';
    const who = b.label ?? b.app ?? 'another application';
    return `Camera ${this.source} ${this.device} is in use by ${who}` +
      `${b.purpose ? ' (' + b.purpose + ')' : ''}${b.host ? ' on ' + b.host : ''}. ` +
      (b.app === 'hector-inspection'
        ? 'Stop the inspection script to run camera checks on it, or use "Test Image" with saved frames.'
        : 'Wait for it to finish.');
  }

  private camera() {
    return {
      source: this.source,
      index: this.device,
      warmup_frames: this.warmupFrames,
      warmup_seconds: this.warmupSeconds,
    };
  }

  // =========================
  // CHECK ACTIONS
  // =========================
  get selectedCheckCount(): number {
    return Object.values(this.checks).filter((value) => value).length;
  }

  private defaultChecks(): DiagnosticChecks {
    return { focus: true, brightness: true, contrast: true, contamination: true, calibration: false, stability: true };
  }

  selectAllChecks(): void {
    this.checks = { focus: true, brightness: true, contrast: true, contamination: true, calibration: true, stability: true };
  }

  serverDefaults(): void {
    this.checks = this.defaultChecks();
  }

  /** null = "no checks field" (server defaults), as the API documents. */
  private checkList(): CheckName[] | null {
    const list = (Object.keys(this.checks) as CheckName[]).filter((k) => this.checks[k]);
    const isDefault = list.length === SERVER_DEFAULT_CHECKS.length && SERVER_DEFAULT_CHECKS.every((c) => list.includes(c));
    return isDefault ? null : list;
  }

  // =========================
  // RUN CAMERA CHECKS
  // =========================
  runChecks(): void {
    if (this.runningChecks || !this.selectedCheckCount) return;
    this.runningChecks = true;
    this.notice = null;
    this.api.runChecks({
      ...this.camera(),
      checks: this.checkList(),
      num_frames: Math.min(50, Math.max(1, this.framesToCapture)),
      use_golden: this.useGoldenReferences,
      frame_encoding: 'base64',
    }).subscribe({
      next: (res) => {
        this.runningChecks = false;
        this.openResult(res);
        this.refreshReports();
      },
      error: (err) => {
        this.runningChecks = false;
        this.showNotice(err?.status === 409 ? 'warning' : 'error', apiErrorMessage(err, 'Camera checks failed'));
        this.refreshDevices(true);
      },
    });
  }

  // =========================
  // TEST IMAGE
  // =========================
  /** Called with p-fileUpload's own file list after every select/remove/clear. */
  onFilesChanged(files: File[] | null | undefined): void {
    this.selectedFiles = [...(files ?? [])];
  }

  analyzeImages(): void {
    if (!this.selectedFiles.length || this.analyzing) return;
    this.analyzing = true;
    this.notice = null;
    this.api.testImages(this.selectedFiles, this.checkList(), this.useGoldenReferences).subscribe({
      next: (res) => {
        this.analyzing = false;
        this.openResult(res);
        this.refreshReports();
      },
      error: (err) => {
        this.analyzing = false;
        this.showNotice('error', apiErrorMessage(err, 'Image analysis failed'));
      },
    });
  }

  formatFileSize(bytes: number): string {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.floor(Math.log(bytes) / Math.log(1024));
    const size = bytes / Math.pow(1024, index);
    return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
  }

  // =========================
  // LIVE
  // =========================
  startLiveStream(): void {
    if (this.liveRunning) return;
    this.notice = null;
    this.liveFrame = null;
    this.liveModules = [];
    this.liveLog = [];
    this.livePaused = false;
    const handle = this.api.liveStream({
      ...this.camera(),
      checks: this.checkList(),
      max_frames: this.liveMaxFrames || 0,
      calibration_interval: this.liveCalibrationInterval || 0,
      use_golden: this.useGoldenReferences,
      detailed: this.detailedMetrics,
    });
    this.live = handle;
    this.liveRunning = true;
    this.liveSub = handle.messages$.subscribe({
      next: (m) => this.onLiveMessage(m),
      error: (e) => {
        this.liveRunning = false;
        this.showNotice('error', e?.message ?? 'Live stream failed');
        this.refreshDevices(true);
      },
      complete: () => {
        this.liveRunning = false;
        this.live = null;
        this.refreshDevices(true);
      },
    });
  }

  private onLiveMessage(m: LiveMessage): void {
    switch (m.type) {
      case 'frame':
        this.liveFrame = m;
        this.liveModules = MODULE_ORDER.filter((k) => m.results[k]).map((k) => ({
          key: k,
          label: MODULE_LABEL[k] ?? k,
          status: String(m.results[k].status),
          summary: this.liveSummary(k, m.results[k]),
        }));
        break;
      case 'saved':
        this.pushLiveLog(`Snapshot saved (frame ${m.frame_index + 1}, ${m.status}) → ${m.report_id}`);
        this.refreshReports();
        break;
      case 'ack':
        if (m.paused !== undefined) this.livePaused = m.paused;
        if (m.detailed !== undefined) this.detailedMetrics = m.detailed;
        break;
      case 'info':
        this.pushLiveLog(...m.lines);
        break;
      case 'stopped':
        this.pushLiveLog(`Stopped (${m.reason}) after ${m.frames_sent} frames`);
        break;
      default:
        // {"type":"error"} during streaming, or a plain {"error"} when rejected (400/409)
        this.showNotice('error', (m as { error: string }).error);
    }
  }

  private liveSummary(key: string, r: ModuleResult): string {
    const pick: Record<string, string> = {
      focus: 'laplacian_var', exposure: 'mean_intensity', contrast: 'rms_contrast',
      contamination: 'fov_pct_affected', calibration: 'reprojection_error', stability: 'temporal_std_mean',
    };
    const f = pick[key];
    const v = f ? r[f] : undefined;
    return typeof v === 'number' ? `${METRIC_LABELS[f]?.[0] ?? f}: ${this.fmt(v)}${METRIC_LABELS[f]?.[1] ?? ''}` : '';
  }

  private pushLiveLog(...lines: string[]): void {
    this.liveLog = [...lines.map((l) => `${new Date().toLocaleTimeString()}  ${l}`), ...this.liveLog].slice(0, 30);
  }

  liveAction(action: 'save' | 'pause' | 'resume' | 'info' | 'detail'): void {
    this.live?.send(action);
  }

  stopLiveStream(): void {
    if (this.live) this.live.send('stop');
    // give the server a moment to send "stopped", then close the socket
    setTimeout(() => this.liveSub?.unsubscribe(), 400);
    this.liveRunning = false;
  }

  // =========================
  // GOLDEN REFERENCES
  // =========================
  refreshGoldenReferences(): void {
    this.api.goldenStatus().subscribe({
      next: (g) => (this.goldenCards = this.buildGoldenCards(g)),
      error: (err) => this.showNotice('error', apiErrorMessage(err, 'Could not read golden reference status')),
    });
  }

  private buildGoldenCards(g: GoldenStatusResponse): GoldenCard[] {
    const when = (s?: string) => (s ? 'Updated ' + new Date(s).toLocaleString('en-GB') : 'Not captured yet');
    const cal = g.calibration;
    return [
      { key: 'histogram', title: 'Histogram', present: g.histogram.exists, warn: false,
        lines: [when(g.histogram.updated_utc)], path: g.histogram.path ?? 'golden_reference/golden_hist.npy' },
      { key: 'flat_field', title: 'Flat-field', present: g.flat_field.exists, warn: false,
        lines: [when(g.flat_field.updated_utc)], path: g.flat_field.path ?? 'golden_reference/golden_flat.png' },
      { key: 'focus_thresholds', title: 'Focus thresholds', present: g.focus_thresholds.exists, warn: false,
        lines: [when(g.focus_thresholds.updated_utc)],
        path: g.focus_thresholds.path ?? 'golden_reference/focus_thresholds.json' },
      { key: 'calibration', title: 'Calibration', present: cal.exists, warn: !!cal.low_view_diversity,
        lines: cal.exists
          ? [
              `Reprojection error: ${cal.reprojection_error != null ? this.fmt(cal.reprojection_error) + ' px' : '—'}`,
              `View span ratio: ${cal.view_span_ratio != null ? this.fmt(cal.view_span_ratio) + '×' : '—'}`,
              ...(cal.low_view_diversity ? ['Low view diversity: recapture at varied distances'] : []),
            ]
          : ['Not captured yet'],
        path: cal.path ?? 'golden_reference/calibration_baseline.json' },
    ];
  }

  startGoldenCaptureSession(): void {
    if (this.goldenWizardRunning || this.goldenWizardFrames < 1 || this.goldenWizardFrames > 50) return;
    this.goldenWizardRunning = true;
    this.goldenResult = null;
    this.notice = null;
    this.api.goldenSessionStart({
      ...this.camera(),
      kind: this.goldenWizardKind,
      max_frames: this.goldenWizardFrames,
      save_samples: this.saveGoldenRawSamples,
    }).subscribe({
      next: (s) => {
        this.wizardSessionId = s.session_id;
        this.wizardCaptured = 0;
        this.wizardMax = s.max_frames;
        this.startPreview();
      },
      error: (err) => {
        this.goldenWizardRunning = false;
        this.showNotice(err?.status === 409 ? 'warning' : 'error', apiErrorMessage(err, 'Could not start the session'));
      },
    });
  }

  private startPreview(): void {
    this.previewSub?.unsubscribe();
    let inFlight = false;
    this.previewSub = interval(700).subscribe(() => {
      if (!this.wizardSessionId || inFlight || this.wizardBusy) return;
      inFlight = true;
      this.api.goldenSessionPreview(this.wizardSessionId).subscribe({
        next: (p) => {
          inFlight = false;
          this.wizardPreview = `data:${p.frame.mime};base64,${p.frame.value}`;
          this.wizardChessboard = p.chessboard_found;
          this.wizardCaptured = p.captured;
        },
        error: (err) => {
          inFlight = false;
          if (err?.status === 404) this.resetWizard('Capture session expired (idle timeout).');
        },
      });
    });
  }

  captureGoldenFrame(): void {
    if (!this.wizardSessionId || this.wizardBusy) return;
    this.wizardBusy = true;
    this.api.goldenSessionCapture(this.wizardSessionId).subscribe({
      next: (c) => {
        this.wizardBusy = false;
        this.wizardCaptured = c.captured;
        if (c.warnings.length) this.showNotice('warning', c.warnings.join(' '));
        if (c.max_reached) this.finishGoldenCaptureSession();
      },
      error: (err) => {
        this.wizardBusy = false;
        this.showNotice('error', apiErrorMessage(err, 'Capture failed'));
      },
    });
  }

  finishGoldenCaptureSession(): void {
    if (!this.wizardSessionId) return;
    const id = this.wizardSessionId;
    this.wizardBusy = true;
    this.previewSub?.unsubscribe();
    this.api.goldenSessionFinish(id).subscribe({
      next: (r) => {
        this.goldenResult = this.describeGolden('Capture wizard', r);
        this.resetWizard();
        this.refreshGoldenReferences();
      },
      error: (err) => {
        this.resetWizard();
        this.showNotice('error', apiErrorMessage(err, 'Could not save the golden reference'));
      },
    });
  }

  /** "Stop session" = cancel without saving (frees the camera). */
  stopGoldenCaptureSession(): void {
    if (!this.wizardSessionId) return;
    const id = this.wizardSessionId;
    this.api.goldenSessionCancel(id).subscribe({ error: () => {} });
    this.resetWizard('Capture session cancelled – nothing was saved.');
  }

  private resetWizard(message?: string): void {
    this.previewSub?.unsubscribe();
    this.wizardSessionId = null;
    this.wizardPreview = null;
    this.wizardChessboard = null;
    this.wizardBusy = false;
    this.goldenWizardRunning = false;
    if (message) this.showNotice('info', message);
    this.refreshDevices(true);
  }

  runGoldenQuickCapture(): void {
    if (this.goldenBurstRunning || this.goldenBurstFrames < 1 || this.goldenBurstFrames > 50) return;
    this.goldenBurstRunning = true;
    this.goldenResult = null;
    this.notice = null;
    this.api.goldenCalibrate({
      ...this.camera(),
      kind: this.goldenBurstKind,
      num_frames: this.goldenBurstFrames,
      save_samples: this.saveGoldenRawSamples,
    }).subscribe({
      next: (r) => {
        this.goldenBurstRunning = false;
        this.goldenResult = this.describeGolden('Quick capture', r);
        this.refreshGoldenReferences();
      },
      error: (err) => {
        this.goldenBurstRunning = false;
        this.showNotice(err?.status === 409 ? 'warning' : 'error', apiErrorMessage(err, 'Quick capture failed'));
      },
    });
  }

  private describeGolden(title: string, r: GoldenCalibrateResponse) {
    const saved = Object.entries(r.saved_paths).filter(([k]) => k !== 'samples_dir');
    const lines = [
      ...saved.map(([k, v]) => `Saved ${k.replace(/_/g, ' ')} → ${v}`),
      ...(r.saved_paths['samples_dir'] ? [`Raw samples → ${r.saved_paths['samples_dir']}`] : []),
      ...(r.frames_captured != null ? [`${r.frames_captured} frame(s) captured`] : []),
      ...r.warnings,
      ...(r.skipped ? [`Skipped: ${r.skipped.reason}`] : []),
    ];
    return { title: `${title} · ${r.kind}`, lines, ok: saved.length > 0 && !r.skipped };
  }

  // =========================
  // REPORTS
  // =========================
  get paginatedReports(): DiagnosticReport[] {
    return this.reports; // already one server page
  }

  get totalReportPages(): number {
    return Math.max(1, Math.ceil(this.totalReports / this.reportsPageSize));
  }

  changeReportsPageSize(): void {
    this.reportsPage = 0;
    this.refreshReports();
  }

  changeReportsPage(direction: number): void {
    const next = this.reportsPage + direction;
    if (next >= 0 && next < this.totalReportPages) {
      this.reportsPage = next;
      this.refreshReports();
    }
  }

  refreshReports(): void {
    this.loadingReports = true;
    this.api.reports(this.reportsPage + 1, this.reportsPageSize).subscribe({
      next: (r) => {
        this.loadingReports = false;
        this.totalReports = r.total;
        this.reports = r.items.map((i) => this.toRow(i));
      },
      error: (err) => {
        this.loadingReports = false;
        this.showNotice('error', apiErrorMessage(err, 'Please try after some time as camera is already in use'));
      },
    });
  }

  private toRow(i: ReportListItem): DiagnosticReport {
    return {
      id: i.id,
      time: i.timestamp_utc ? this.formatTime(i.timestamp_utc) : '—',
      score: i.composite_score ?? null,
      status: i.read_error ? 'ERROR' : (i.composite_status ?? 'ERROR'),
    };
  }

  openReport(row: DiagnosticReport): void {
    this.api.report(row.id).subscribe({
      next: (d) => this.showReport(d.id, d.report, d.frame_base64 ? `data:image/png;base64,${d.frame_base64}` : null, []),
      error: (err) => this.showNotice('error', apiErrorMessage(err, 'Could not open report')),
    });
  }

  /** Result of Run checks / Test image -> straight into the report view. */
  private openResult(res: RunChecksResponse): void {
    const src = res.frame.encoding === 'base64' && res.frame.value ? `data:image/png;base64,${res.frame.value}` : null;
    this.showReport(res.report_id, res.report, src, res.warnings);
    this.activeTabIndex = this.TAB_REPORTS;
    if (res.warnings.length) this.showNotice('warning', res.warnings.join(' '));
  }

  private showReport(id: string, report: Report, frameSrc: string | null, warnings: string[]): void {
    this.selectedReport = {
      id,
      report,
      frameSrc,
      warnings,
      time: this.formatTime(report.timestamp_utc),
      score: report.composite?.score ?? null,
      status: report.composite?.status ?? 'ERROR',
    };
    this.reportModules = this.buildModuleViews(report);
    this.showContaminationBlocks = true;
    this.imageSize = { w: 0, h: 0 };
  }

  closeReport(): void {
    this.selectedReport = null;
    this.reportModules = [];
  }

  downloadReport(r: OpenReport): void {
    const blob = new Blob([JSON.stringify({ id: r.id, ...r.report }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${r.id.split('/').pop() || 'diagnostic-report'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  onReportImageLoad(ev: Event): void {
    const img = ev.target as HTMLImageElement;
    this.imageSize = { w: img.naturalWidth, h: img.naturalHeight };
  }

  get blobBoxes(): number[][] {
    const c = this.selectedReport?.report.modules['contamination'];
    const boxes = (c?.['blob_boxes'] as number[][] | undefined) ?? [];
    const statics = (c?.['static_defect_boxes'] as number[][] | undefined) ?? [];
    return [...boxes, ...statics].filter((b) => Array.isArray(b) && b.length === 4);
  }

  get reportChecksText(): string {
    return this.reportModules.map((m) => m.label).join(', ') || '—';
  }

  get gaugeBackground(): string {
    const s = this.selectedReport?.score ?? 0;
    const color = this.selectedReport?.status === 'FAIL' ? '#e35d6a' : this.selectedReport?.status === 'WARN' ? '#f3b52b' : '#35c995';
    const deg = (s / 100) * 180;
    return `conic-gradient(from 270deg, ${color} 0deg, ${color} ${deg}deg, #e5ebef ${deg}deg, #e5ebef 180deg, transparent 180deg)`;
  }

  private buildModuleViews(report: Report): ModuleView[] {
    const comp = report.composite ?? ({} as Report['composite']);
    const views: ModuleView[] = [];
    const keys = [...MODULE_ORDER.filter((k) => report.modules?.[k]),
      ...Object.keys(report.modules ?? {}).filter((k) => !(MODULE_ORDER as string[]).includes(k))];
    for (const key of keys) {
      const m = report.modules[key];
      const metrics: MetricRow[] = [];
      let grid: ModuleView['grid'] = null;
      for (const [f, v] of Object.entries(m)) {
        if (f === 'status' || f === 'details' || f.endsWith('_boxes')) continue;
        if (Array.isArray(v) && v.length && Array.isArray(v[0])) {
          grid = this.toGrid(f === 'grid_vars' ? 'Focus by region' : f === 'uniformity_map' ? 'Uniformity map' : f,
            v as number[][]);
          continue;
        }
        if (v === null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') {
          const [label, unit] = METRIC_LABELS[f] ?? [this.humanize(f), ''];
          metrics.push({ label, value: v === null ? '—' : typeof v === 'number' ? this.fmt(v) + unit : String(v) });
        }
      }
      const details = (m.details ?? {}) as Record<string, unknown>;
      const flags = Object.entries(FLAG_TEXT).filter(([k]) => details[k] === true).map(([, t]) => t);
      views.push({
        key, label: MODULE_LABEL[key] ?? this.humanize(key), status: String(m.status), metrics, grid, flags,
        weight: comp.weights?.[key] ?? null, score: comp.module_scores?.[key] ?? null,
      });
    }
    if (report.calibration_skipped && !report.modules?.['calibration']) {
      views.push({ key: 'calibration', label: 'Calibration', status: 'SKIPPED',
        metrics: [{ label: 'Reason', value: report.calibration_skipped.reason }], grid: null, flags: [],
        weight: null, score: null });
    }
    return views;
  }

  private toGrid(title: string, rows: number[][]): ModuleView['grid'] {
    const flat = rows.flat().filter((x) => typeof x === 'number');
    const min = Math.min(...flat);
    const max = Math.max(...flat);
    return {
      title: `${title} (${rows.length}×${rows[0].length})`,
      cols: rows[0].length,
      cells: rows.flat().map((v) => ({ text: this.fmt(v), level: max > min ? (v - min) / (max - min) : 1 })),
    };
  }

  cellColor(level: number): string {
    // low = dark, high = light (same scale as the original legend)
    const a = [51, 127, 153];
    const b = [99, 195, 213];
    const c = a.map((x, i) => Math.round(x + (b[i] - x) * level));
    return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
  }

  // =========================
  // HELPERS
  // =========================
  statusClass(s: string | null | undefined): string {
    return 'status-' + String(s ?? 'fail').toLowerCase();
  }

  statusIcon(s: string | null | undefined): string {
    return s === 'PASS' ? 'pi-check-circle' : s === 'WARN' ? 'pi-exclamation-triangle'
      : s === 'SKIPPED' ? 'pi-minus-circle' : 'pi-times-circle';
  }

  fmt(v: number): string {
    if (!isFinite(v)) return String(v);
    const a = Math.abs(v);
    if (a >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (a >= 100) return v.toFixed(1);
    if (a >= 1) return v.toFixed(2);
    return v.toFixed(3);
  }

  private humanize(s: string): string {
    const t = s.replace(/_/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  private formatTime(iso: string): string {
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false,
    });
  }

  showNotice(kind: Notice['kind'], text: string): void {
    this.notice = { kind, text };
  }
}
