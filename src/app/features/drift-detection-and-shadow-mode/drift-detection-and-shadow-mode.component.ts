
import { Component, OnInit, OnDestroy } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subscription, interval, of } from 'rxjs';
import { catchError, finalize, startWith, switchMap } from 'rxjs/operators';

type MonitoringPanel =
  | 'overview'
  | 'golden-sample'
  | 'drift-detection'
  | 'shadow-mode';

type SourceMode = 'camera' | 'folder';

interface ApiHealth {
  status: string;
  time?: number;
}

interface ClassMapResponse {
  classes_path?: string;
  classes: Record<string, string>;
}

interface GoldenSampleResponse {
  annotations_path: string;
  features_path: string;
  meta_path: string;
  num_images: number;
}

interface DriftMetric {
  psi?: number;
  ks_stat?: number;
  p_value?: number;
  drift_flag?: boolean;
}

interface ClassDistributionMetric {
  golden_pct?: number;
  live_pct?: number;
  abs_diff?: number;
}

interface DatasetPerformance {
  map50?: number;
  map50_95?: number;
  precision?: number;
  recall?: number;
}

interface DriftReport {
  timestamp: number;
  weights: string;
  num_frames: number;
  image_stat_drift: Record<string, DriftMetric>;
  class_distribution_drift: Record<string, ClassDistributionMetric>;
  dataset_performance?: DatasetPerformance | null;
}

interface DriftHistoryResponse {
  log_path?: string;
  total_runs: number;
  runs: DriftReport[];
}

interface ClassSimilarity {
  matched?: number;
  agreement_pct?: number;
}

interface ModelClassDiff {
  old_classes: string[];
  new_classes: string[];
  classes_added_in_new_model: string[];
  classes_removed_in_new_model: string[];
  has_new_classes: boolean;
  new_classes_observed_in_this_run: string[];
}

interface ShadowReport {
  timestamp: number;
  num_images: number;
  mean_class_agreement_rate: number;
  mean_confidence_delta: number;
  total_new_only_detections: number;
  total_old_only_detections: number;
  overall_class_similarity_pct: number;
  class_similarity_by_class: Record<string, ClassSimilarity>;
  model_class_diff: ModelClassDiff;
}

interface ApiError {
  detail?: string;
}

@Component({
  selector: 'app-drift-detection-and-shadow-mode',
  templateUrl: './drift-detection-and-shadow-mode.component.html',
  styleUrls: ['./drift-detection-and-shadow-mode.component.scss']
})
export class DriftDetectionAndShadowModeComponent
  implements OnInit, OnDestroy {

  // --------------------------------------------------
  // API CONFIGURATION
  // --------------------------------------------------

  // Replace with your backend server address.
  readonly apiBaseUrl = 'http://localhost:8000';

  readonly historyLimit = 50;
  readonly requestTimeoutMs = 120000;

  // --------------------------------------------------
  // PAGE / PANEL STATE
  // --------------------------------------------------

  activePanel: MonitoringPanel = 'overview';

  readonly panels: {
    label: string;
    value: MonitoringPanel;
    icon: string;
  }[] = [
    { label: 'Overview', value: 'overview', icon: 'pi pi-th-large' },
    {
      label: 'Golden Sample',
      value: 'golden-sample',
      icon: 'pi pi-camera'
    },
    {
      label: 'Drift Detection',
      value: 'drift-detection',
      icon: 'pi pi-chart-line'
    },
    { label: 'Shadow Mode', value: 'shadow-mode', icon: 'pi pi-clone' }
  ];

  // --------------------------------------------------
  // LOADING STATES
  // --------------------------------------------------

  isCheckingHealth = false;
  isExtractingClasses = false;
  isBuildingGoldenSample = false;
  isRunningDriftCheck = false;
  isLoadingDriftHistory = false;
  isRunningShadowComparison = false;
  isLoadingShadowHistory = false;

  // --------------------------------------------------
  // API / NOTIFICATION STATE
  // --------------------------------------------------

  apiOnline = false;
  apiStatus = 'Checking connection...';
  apiLastChecked: Date | null = null;

  successMessage = '';
  errorMessage = '';

  // --------------------------------------------------
  // RESULTS
  // --------------------------------------------------

  classes: Record<string, string> = {};
  classesPath = 'artifacts/classes.json';

  goldenSampleResult: GoldenSampleResponse | null = null;

  driftReport: DriftReport | null = null;
  driftHistory: DriftReport[] = [];
  driftHistoryTotal = 0;

  shadowReport: ShadowReport | null = null;

  // API history returns the latest shadow run, not a trend.
  shadowHistory: ShadowReport | null = null;

  // --------------------------------------------------
  // SOURCE OPTIONS
  // --------------------------------------------------

  readonly sourceOptions = [
    { label: 'Live Camera', value: 'camera' },
    { label: 'Image Folder', value: 'folder' }
  ];

  readonly cameraOptions = [
    { label: 'Auto Detect', value: 'auto' },
    { label: 'Basler Camera', value: 'basler' },
    { label: 'Webcam 0', value: '0' }
  ];

  readonly pixelFormatOptions = [
    { label: 'Mono8', value: 'Mono8' },
    { label: 'BGR8', value: 'BGR8' },
    { label: 'RGB8', value: 'RGB8' },
    { label: 'BayerRG8', value: 'BayerRG8' }
  ];

  readonly rotationOptions = [
    { label: '0°', value: 0 },
    { label: '90°', value: 90 },
    { label: '180°', value: 180 },
    { label: '270°', value: 270 }
  ];

  readonly historyLimitOptions = [
    { label: '10 runs', value: 10 },
    { label: '25 runs', value: 25 },
    { label: '50 runs', value: 50 },
    { label: '100 runs', value: 100 }
  ];

  // --------------------------------------------------
  // FORMS
  // --------------------------------------------------

  goldenSampleForm: FormGroup;
  driftForm: FormGroup;
  shadowForm: FormGroup;
  classesForm: FormGroup;

  // --------------------------------------------------
  // FILTERS / DISPLAY SETTINGS
  // --------------------------------------------------

  driftHistoryLimit = 50;
  autoRefreshHealth = false;

  private readonly subscriptions = new Subscription();

  constructor(
    private readonly http: HttpClient,
    private readonly fb: FormBuilder
  ) {
    this.goldenSampleForm = this.fb.group({
      weights: ['models/best.pt', Validators.required],
      sourceMode: ['camera' as SourceMode, Validators.required],
      camera_source: ['basler', Validators.required],
      images_dir: [''],
      pixel_format: ['Mono8'],
      rotate: [180],
      num_frames: [30, [Validators.required, Validators.min(1)]],
      every_n: [5, [Validators.required, Validators.min(1)]],
      warmup_frames: [15, [Validators.required, Validators.min(0)]],
      out_dir: ['golden_samples/latest', Validators.required]
    });

    this.driftForm = this.fb.group({
      weights: ['models/best.pt', Validators.required],
      golden_dir: ['golden_samples/latest', Validators.required],
      sourceMode: ['camera' as SourceMode, Validators.required],
      video_source: ['basler', Validators.required],
      live_dir: [''],
      pixel_format: ['Mono8'],
      rotate: [180],
      num_frames: [30, [Validators.required, Validators.min(1)]],
      every_n: [5, [Validators.required, Validators.min(1)]],
      data_yaml: [''],
      split: ['val']
    });

    this.shadowForm = this.fb.group({
      old_weights: ['models/current.pt', Validators.required],
      new_weights: ['models/candidate_v2.pt', Validators.required],
      sourceMode: ['camera' as SourceMode, Validators.required],
      camera_source: ['basler', Validators.required],
      images_dir: [''],
      pixel_format: ['Mono8'],
      rotate: [180],
      num_frames: [30, [Validators.required, Validators.min(1)]],
      every_n: [5, [Validators.required, Validators.min(1)]],
      include_per_image: [false]
    });

    this.classesForm = this.fb.group({
      weights: ['models/best.pt', Validators.required],
      out: ['artifacts/classes.json']
    });
  }

  // --------------------------------------------------
  // LIFECYCLE
  // --------------------------------------------------

  ngOnInit(): void {
    this.checkHealth();
    this.loadClasses();
    this.loadDriftHistory();
    this.loadShadowHistory();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  // --------------------------------------------------
  // PANEL NAVIGATION
  // --------------------------------------------------

  setActivePanel(panel: MonitoringPanel): void {
    this.activePanel = panel;
    this.clearMessages();
  }

  // --------------------------------------------------
  // HEALTH CHECK
  // --------------------------------------------------

  checkHealth(): void {
    this.isCheckingHealth = true;

    this.http.get<ApiHealth>(
      `${this.apiBaseUrl}/health`
    ).pipe(
      catchError((error: HttpErrorResponse) => {
        this.apiOnline = false;
        this.apiStatus = 'Offline';
        this.handleError(error, 'Unable to connect to the monitoring API.');
        return of(null);
      }),
      finalize(() => {
        this.isCheckingHealth = false;
        this.apiLastChecked = new Date();
      })
    ).subscribe(response => {
      if (!response) {
        return;
      }

      this.apiOnline = response.status === 'ok';
      this.apiStatus = this.apiOnline ? 'Online' : 'Unavailable';
    });
  }

  // --------------------------------------------------
  // CLASS EXTRACTION
  // --------------------------------------------------

  extractClasses(): void {
    if (this.classesForm.invalid) {
      this.classesForm.markAllAsTouched();
      return;
    }

    this.clearMessages();
    this.isExtractingClasses = true;

    const formValue = this.classesForm.getRawValue();

    this.http.post<ClassMapResponse>(
      `${this.apiBaseUrl}/api/classes/extract`,
      {
        weights: formValue.weights,
        out: formValue.out || 'artifacts/classes.json'
      }
    ).pipe(
      catchError((error: HttpErrorResponse) => {
        this.handleError(error, 'Failed to extract model classes.');
        return of(null);
      }),
      finalize(() => {
        this.isExtractingClasses = false;
      })
    ).subscribe(response => {
      if (!response) {
        return;
      }

      this.classes = response.classes || {};
      this.classesPath = response.classes_path || formValue.out;

      this.classesForm.patchValue({
        out: this.classesPath
      });

      this.successMessage = 'Model classes extracted successfully.';
    });
  }

  loadClasses(): void {
    const params = new HttpParams().set(
      'classes_path',
      this.classesPath
    );

    this.http.get<ClassMapResponse>(
      `${this.apiBaseUrl}/api/classes`,
      { params }
    ).pipe(
      catchError(() => of(null))
    ).subscribe(response => {
      if (response?.classes) {
        this.classes = response.classes;
      }
    });
  }

  // --------------------------------------------------
  // GOLDEN SAMPLE
  // --------------------------------------------------

  buildGoldenSample(): void {
    if (this.goldenSampleForm.invalid) {
      this.goldenSampleForm.markAllAsTouched();
      return;
    }

    this.clearMessages();

    const value = this.goldenSampleForm.getRawValue();
    const request: Record<string, unknown> = {
      weights: value.weights,
      pixel_format: value.pixel_format,
      rotate: value.rotate,
      num_frames: value.num_frames,
      out_dir: value.out_dir
    };

    if (value.sourceMode === 'camera') {
      request['camera_source'] = value.camera_source;
      request['every_n'] = value.every_n;
      request['warmup_frames'] = value.warmup_frames;
    } else {
      if (!this.hasText(value.images_dir)) {
        this.errorMessage = 'Enter an image folder path.';
        return;
      }

      request['images_dir'] = value.images_dir;
    }

    this.isBuildingGoldenSample = true;

    this.http.post<GoldenSampleResponse>(
      `${this.apiBaseUrl}/api/golden-sample`,
      request
    ).pipe(
      catchError((error: HttpErrorResponse) => {
        this.handleError(error, 'Failed to build the golden sample.');
        return of(null);
      }),
      finalize(() => {
        this.isBuildingGoldenSample = false;
      })
    ).subscribe(response => {
      if (!response) {
        return;
      }

      this.goldenSampleResult = response;
      this.successMessage =
        `Golden sample created with ${response.num_images} images.`;
    });
  }

  // --------------------------------------------------
  // DRIFT DETECTION
  // --------------------------------------------------

  runDriftCheck(): void {
    if (this.driftForm.invalid) {
      this.driftForm.markAllAsTouched();
      return;
    }

    this.clearMessages();

    const value = this.driftForm.getRawValue();
    const request: Record<string, unknown> = {
      weights: value.weights,
      golden_dir: value.golden_dir,
      num_frames: value.num_frames,
      rotate: value.rotate
    };

    if (value.sourceMode === 'camera') {
      request['video_source'] = value.video_source;
      request['pixel_format'] = value.pixel_format;
      request['every_n'] = value.every_n;
    } else {
      if (!this.hasText(value.live_dir)) {
        this.errorMessage = 'Enter a live image folder path.';
        return;
      }

      request['live_dir'] = value.live_dir;
    }

    if (this.hasText(value.data_yaml)) {
      request['data_yaml'] = value.data_yaml;
    }

    if (this.hasText(value.split)) {
      request['split'] = value.split;
    }

    this.isRunningDriftCheck = true;

    this.http.post<DriftReport>(
      `${this.apiBaseUrl}/api/drift/run`,
      request
    ).pipe(
      catchError((error: HttpErrorResponse) => {
        this.handleError(error, 'Drift check failed.');
        return of(null);
      }),
      finalize(() => {
        this.isRunningDriftCheck = false;
      })
    ).subscribe(response => {
      if (!response) {
        return;
      }

      this.driftReport = response;
      this.successMessage = 'Drift check completed successfully.';

      this.loadDriftHistory();
    });
  }

  loadDriftHistory(): void {
    this.isLoadingDriftHistory = true;

    const params = new HttpParams()
      .set('limit', this.driftHistoryLimit.toString());

    this.http.get<DriftHistoryResponse>(
      `${this.apiBaseUrl}/api/drift/history`,
      { params }
    ).pipe(
      catchError(() => of(null)),
      finalize(() => {
        this.isLoadingDriftHistory = false;
      })
    ).subscribe(response => {
      if (!response) {
        return;
      }

      this.driftHistory = response.runs || [];
      this.driftHistoryTotal = response.total_runs || 0;
    });
  }

  // --------------------------------------------------
  // SHADOW MODE
  // --------------------------------------------------

  runShadowComparison(): void {
    if (this.shadowForm.invalid) {
      this.shadowForm.markAllAsTouched();
      return;
    }

    this.clearMessages();

    const value = this.shadowForm.getRawValue();
    const request: Record<string, unknown> = {
      old_weights: value.old_weights,
      new_weights: value.new_weights,
      num_frames: value.num_frames,
      rotate: value.rotate,
      include_per_image: value.include_per_image
    };

    if (value.sourceMode === 'camera') {
      request['camera_source'] = value.camera_source;
      request['pixel_format'] = value.pixel_format;
      request['every_n'] = value.every_n;
    } else {
      if (!this.hasText(value.images_dir)) {
        this.errorMessage = 'Enter a shadow evaluation image folder.';
        return;
      }

      request['images_dir'] = value.images_dir;
    }

    this.isRunningShadowComparison = true;

    this.http.post<ShadowReport>(
      `${this.apiBaseUrl}/api/shadow/run`,
      request
    ).pipe(
      catchError((error: HttpErrorResponse) => {
        this.handleError(error, 'Shadow comparison failed.');
        return of(null);
      }),
      finalize(() => {
        this.isRunningShadowComparison = false;
      })
    ).subscribe(response => {
      if (!response) {
        return;
      }

      this.shadowReport = response;
      this.shadowHistory = response;

      this.successMessage = 'Model comparison completed successfully.';
    });
  }

  loadShadowHistory(): void {
    this.isLoadingShadowHistory = true;

    this.http.get<ShadowReport>(
      `${this.apiBaseUrl}/api/shadow/history`
    ).pipe(
      catchError(() => of(null)),
      finalize(() => {
        this.isLoadingShadowHistory = false;
      })
    ).subscribe(response => {
      if (response) {
        this.shadowHistory = response;
      }
    });
  }

  // --------------------------------------------------
  // DRIFT / SHADOW DISPLAY HELPERS
  // --------------------------------------------------

  get driftMetrics(): {
    name: string;
    psi: number | null;
    ksStat: number | null;
    pValue: number | null;
    driftFlag: boolean;
  }[] {
    if (!this.driftReport?.image_stat_drift) {
      return [];
    }

    return Object.entries(this.driftReport.image_stat_drift)
      .map(([name, metric]) => ({
        name,
        psi: metric.psi ?? null,
        ksStat: metric.ks_stat ?? null,
        pValue: metric.p_value ?? null,
        driftFlag: metric.drift_flag === true
      }));
  }

  get classDistributionRows(): {
    className: string;
    goldenPct: number | null;
    livePct: number | null;
    absDiff: number | null;
  }[] {
    if (!this.driftReport?.class_distribution_drift) {
      return [];
    }

    return Object.entries(this.driftReport.class_distribution_drift)
      .map(([className, metric]) => ({
        className,
        goldenPct: metric.golden_pct ?? null,
        livePct: metric.live_pct ?? null,
        absDiff: metric.abs_diff ?? null
      }));
  }

  get shadowClassRows(): {
    className: string;
    matched: number;
    agreementPct: number | null;
  }[] {
    if (!this.shadowReport?.class_similarity_by_class) {
      return [];
    }

    return Object.entries(this.shadowReport.class_similarity_by_class)
      .map(([className, metric]) => ({
        className,
        matched: metric.matched ?? 0,
        agreementPct: metric.agreement_pct ?? null
      }));
  }

  get hasDrift(): boolean {
    return this.driftMetrics.some(metric => metric.driftFlag);
  }

  get addedClasses(): string[] {
    return this.shadowReport?.model_class_diff
      ?.classes_added_in_new_model || [];
  }

  get removedClasses(): string[] {
    return this.shadowReport?.model_class_diff
      ?.classes_removed_in_new_model || [];
  }

  get observedNewClasses(): string[] {
    return this.shadowReport?.model_class_diff
      ?.new_classes_observed_in_this_run || [];
  }

  get hasNewClasses(): boolean {
    return this.shadowReport?.model_class_diff?.has_new_classes === true;
  }

  formatPercent(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) {
      return '—';
    }

    return `${(value * 100).toFixed(1)}%`;
  }

  formatNumber(
    value: number | null | undefined,
    digits = 3
  ): string {
    if (value == null || !Number.isFinite(value)) {
      return '—';
    }

    return value.toFixed(digits);
  }

  formatTimestamp(timestamp: number | null | undefined): string {
    if (timestamp == null || !Number.isFinite(timestamp)) {
      return '—';
    }

    // API timestamps are Unix seconds.
    return new Date(timestamp * 1000).toLocaleString();
  }

  // --------------------------------------------------
  // NOTIFICATIONS / ERROR HANDLING
  // --------------------------------------------------

  clearMessages(): void {
    this.successMessage = '';
    this.errorMessage = '';
  }

  private hasText(value: unknown): boolean {
    return typeof value === 'string' && value.trim().length > 0;
  }

  private handleError(
    error: HttpErrorResponse,
    fallbackMessage: string
  ): void {
    const apiError = error.error as ApiError | null;

    if (error.status === 0) {
      this.errorMessage =
        'Cannot reach the monitoring API. Check the server and CORS settings.';
      this.apiOnline = false;
      this.apiStatus = 'Offline';
      return;
    }

    if (error.status === 503) {
      this.errorMessage =
        'Camera unavailable. Check the camera connection and try again.';
      return;
    }

    if (error.status === 400) {
      this.errorMessage =
        apiError?.detail || 'Invalid request. Check the form values.';
      return;
    }

    if (error.status === 404) {
      this.errorMessage =
        apiError?.detail || 'A requested model, baseline, or log was not found.';
      return;
    }

    // Keep exception details out of the end-user notification.
    this.errorMessage =
      error.status >= 500
        ? 'Something went wrong on the monitoring server.'
        : apiError?.detail || fallbackMessage;
  }
}
