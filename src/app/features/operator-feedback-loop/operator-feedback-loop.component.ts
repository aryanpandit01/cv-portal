import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { finalize, firstValueFrom, Subscription, timer } from 'rxjs';
import { environment } from 'src/environments/environment';
import { MessageService } from 'primeng/api';

interface InspectionMetrics {
  totalBottles: number;
  passedBottles: number;
  failedBottles: number;
  passRate: number;
}

interface InspectionRun {
  runId: string;
  startedAt: string | Date;
  duration?: string;
  totalBottles: number;
  passedBottles: number;
  failedBottles: number;
  passRate: number;
  status: string;
}

interface BottleCapture {
  stem: string;
  imageUrl?: string;
  machineVerdict: string;
  fillPercent: number;
  nataPercent: number;
  reviewed: boolean;
  boxesWrong?: boolean;
  notes?: string;
  detections?: any[];
  metadata?: any;
}

interface CameraSourceOption {
  label: string;
  value: string;
}

@Component({
  selector: 'app-operator-feedback-loop',
  templateUrl: './operator-feedback-loop.component.html',
  styleUrls: ['./operator-feedback-loop.component.scss']
})
export class OperatorFeedbackLoopComponent implements OnInit, OnDestroy {

  /*
   * Use your environment API URL when it points to FastAPI.
   * Example: http://localhost:8000
   *
   * If environment.apiUrl already includes /api, adjust it
   * so it points to the FastAPI root instead.
   */
  private readonly apiUrl = (
    environment as any
  ).inspectionApiUrl || 'http://localhost:8000';

  private statusSubscription?: Subscription;
  private destroyed = false;

  activeTabIndex = 0;

  loadingRuns = false;
  loadingCaptures = false;
  savingConfiguration = false;
  exportingDataset = false;
  submittingReview = false;

  systemOnline = false;
  inspectionRunning = false;
  inspectionStatus = 'Checking status';
  cameraName = 'Basler';
  currentRunId = '';

  runDialogVisible = false;
  captureDialogVisible = false;

  selectedRun: InspectionRun | null = null;
  selectedCapture: BottleCapture | null = null;

  reviewNotes = '';
  includeConfirmed = false;

  metrics: InspectionMetrics = {
    totalBottles: 0,
    passedBottles: 0,
    failedBottles: 0,
    passRate: 0
  };

  recentRuns: InspectionRun[] = [];
  captures: BottleCapture[] = [];

  retrainingStats = {
    confirmed: 0,
    wrong: 0,
    relabel: 0
  };

  cameraSources: CameraSourceOption[] = [
    { label: 'Automatic', value: 'auto' },
    { label: 'Basler Camera', value: 'basler' },
    { label: 'USB Camera', value: 'usb' }
  ];

  config: any = {
    CAMERA_SOURCE: 'auto',
    USB_CAMERA_INDEX: 0,
    USB_CAMERA_WIDTH: 1280,
    USB_CAMERA_HEIGHT: 720,
    USB_CAMERA_FPS: 30,
    ROTATE_FRAME: true,
    FILL_PASS_MIN: 0.6,
    NATA_PASS_MAX: 0.8,
    DATASET_DIR: 'dataset',
    SAVE_BOTTLE_CAPTURES: true,
    CAPTURE_JPEG_QUALITY: 92,
    CAPTURE_SAVE_PREVIEW: true,
    CAPTURE_ONLY_LOGGED: true,
    CAPTURE_MAX_TRACKS: 16,
    CAPTURE_QUEUE_SIZE: 32
  };

  runFilter: {
    runId: string;
    fromDate: Date | null;
    toDate: Date | null;
  } = {
    runId: '',
    fromDate: null,
    toDate: null
  };

  captureFilter = {
    session: '',
    dataset: 'dataset',
    onlyUnreviewed: true
  };

  constructor(
    private readonly http: HttpClient,
    private readonly messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.refreshDashboard();
    this.loadConfiguration();
    this.startStatusPolling();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.statusSubscription?.unsubscribe();
    this.clearCaptureImageUrls();
  }

  // ==========================================
  // API HELPERS
  // ==========================================

  private post<T>(path: string, body: unknown = {}): Promise<T> {
    return firstValueFrom(
      this.http.post<T>(`${this.apiUrl}${path}`, body)
    );
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const detail = error.error?.detail;

      if (typeof detail === 'string') {
        return detail;
      }

      if (Array.isArray(detail)) {
        return detail
          .map(item => item.msg || JSON.stringify(item))
          .join(', ');
      }

      if (typeof error.error?.message === 'string') {
        return error.error.message;
      }

      if (error.status === 0) {
        return 'Cannot connect to the inspection API. Check the server and network.';
      }

      return `Request failed (${error.status}): ${error.message}`;
    }

    return error instanceof Error
      ? error.message
      : 'An unexpected error occurred.';
  }

  private showSuccess(message: string): void {
    // PrimeNG p-toast requires MessageService in the module.
    this.toastMessage('success', 'Success', message);
  }

  private showError(message: string): void {
    this.toastMessage('error', 'Error', message);
  }

  private toastMessage(
    severity: string,
    summary: string,
    detail: string
  ): void {
    // Inject MessageService below to enable toast notifications.
    this.messageService.add({
      severity,
      summary,
      detail,
      life: 4000
    });
  }

  // ==========================================
  // DASHBOARD / STATUS
  // ==========================================

  refreshDashboard(): void {
    this.checkInspectionStatus();
    this.loadRunHistory();
  }

  private startStatusPolling(): void {
    this.statusSubscription = timer(0, 3000).subscribe(() => {
      if (!this.destroyed) {
        this.checkInspectionStatus();
      }
    });
  }

  async checkInspectionStatus(): Promise<void> {
    try {
      const response: any = await this.post(
        '/inspection/status',
        { log_lines: 0 }
      );

      if (this.destroyed) {
        return;
      }

      this.systemOnline = true;

      const status = String(
        response.status ?? response.state ?? ''
      ).toUpperCase();

      this.inspectionRunning =
        response.running === true ||
        ['RUNNING', 'PROCESSING', 'STARTING'].includes(status);

      this.inspectionStatus = this.inspectionRunning
        ? 'Inspection Running'
        : this.statusLabel(status);

      this.currentRunId =
        response.run_id ??
        response.runId ??
        this.currentRunId;

      if (response.camera_source) {
        this.cameraName = String(response.camera_source);
      }

      this.updateMetricsFromStatus(response);
    } catch {
      if (!this.destroyed) {
        this.systemOnline = false;
        this.inspectionStatus = 'API Unavailable';
      }
    }
  }

  private statusLabel(status: string): string {
    switch (status) {
      case 'STOPPED':
      case 'IDLE':
        return 'Ready to Inspect';

      case 'COMPLETED':
        return 'Inspection Completed';

      case 'FAILED':
      case 'ERROR':
        return 'Inspection Failed';

      case 'STOPPING':
        return 'Stopping Inspection';

      case 'STARTING':
        return 'Starting Inspection';

      default:
        return status || 'Ready to Inspect';
    }
  }

  private updateMetricsFromStatus(response: any): void {
    const total = Number(
      response.total_bottles ??
      response.totalBottles ??
      response.total_records ??
      response.total_records_processed ??
      this.metrics.totalBottles
    );

    const passed = Number(
      response.passed_bottles ??
      response.passedBottles ??
      response.success_count ??
      this.metrics.passedBottles
    );

    const failed = Number(
      response.failed_bottles ??
      response.failedBottles ??
      response.failure_count ??
      this.metrics.failedBottles
    );

    this.metrics = {
      totalBottles: this.safeNumber(total),
      passedBottles: this.safeNumber(passed),
      failedBottles: this.safeNumber(failed),
      passRate: total > 0
        ? Math.min(100, Math.max(0, passed / total * 100))
        : 0
    };
  }

  getPercentage(value: number): number {
    const total = this.metrics.totalBottles;

    if (total <= 0) {
      return 0;
    }

    return Math.min(100, Math.max(0, value / total * 100));
  }

  private safeNumber(value: unknown): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  }

  // ==========================================
  // START / STOP INSPECTION
  // ==========================================

  async startInspection(): Promise<void> {
    if (this.inspectionRunning || this.savingConfiguration) {
      return;
    }

    this.savingConfiguration = true;

    try {
      const response: any = await this.post(
        '/inspection/start',
        {
          config: this.buildInspectionConfig(),
          headless: true
        }
      );

      this.inspectionRunning = true;
      this.inspectionStatus = 'Starting Inspection';

      this.currentRunId =
        response.run_id ??
        response.runId ??
        '';

      this.metrics = {
        totalBottles: 0,
        passedBottles: 0,
        failedBottles: 0,
        passRate: 0
      };

      this.showSuccess(
        response.message || 'Inspection start requested.'
      );

      await this.checkInspectionStatus();
      this.loadRunHistory();
    } catch (error) {
      this.showError(this.getErrorMessage(error));
    } finally {
      this.savingConfiguration = false;
    }
  }

  async stopInspection(): Promise<void> {
    if (!this.inspectionRunning) {
      return;
    }

    this.savingConfiguration = true;
    this.inspectionStatus = 'Stopping Inspection';

    try {
      const response: any = await this.post(
        '/inspection/stop',
        { timeout_s: 25 }
      );

      this.showSuccess(
        response.message || 'Inspection stop requested.'
      );

      await this.checkInspectionStatus();
      this.loadRunHistory();
    } catch (error) {
      this.showError(this.getErrorMessage(error));
    } finally {
      this.savingConfiguration = false;
    }
  }

  private buildInspectionConfig(): Record<string, unknown> {
    return {
      ...this.config,
      SAVE_BOTTLE_CAPTURES: this.config.SAVE_BOTTLE_CAPTURES
    };
  }

  // ==========================================
  // CONFIGURATION
  // ==========================================

  async loadConfiguration(): Promise<void> {
    try {
      const response: any = await this.post('/config', {});

      /*
       * Support either:
       * { CAMERA_SOURCE: {type, default, ...}, ... }
       * or a direct configuration object.
       */
      const source = response.config ?? response;

      if (!source || typeof source !== 'object') {
        return;
      }

      for (const key of Object.keys(this.config)) {
        if (!(key in source)) {
          continue;
        }

        const entry = source[key];

        if (
          entry &&
          typeof entry === 'object' &&
          !Array.isArray(entry) &&
          'default' in entry
        ) {
          this.config[key] = entry.default;
        } else {
          this.config[key] = entry;
        }
      }

      this.cameraName = this.config.CAMERA_SOURCE;
    } catch (error) {
      /*
       * Keep the local defaults if configuration retrieval fails.
       * The backend still validates configuration on start.
       */
      console.warn(
        'Could not load inspection configuration:',
        this.getErrorMessage(error)
      );
    }
  }

  async saveConfiguration(): Promise<void> {
    if (this.inspectionRunning) {
      this.showError(
        'Stop the inspection before changing configuration.'
      );
      return;
    }

    const validationError = this.validateConfiguration();

    if (validationError) {
      this.showError(validationError);
      return;
    }

    /*
     * The documented API exposes POST /config for discovering
     * available settings. The provided API contract does not
     * define a separate endpoint for persisting settings.
     *
     * Therefore this method validates and reports the settings.
     * Actual application occurs on the next inspection start.
     */
    this.showSuccess(
      'Configuration validated. Settings will be applied when the next inspection starts.'
    );
  }

  private validateConfiguration(): string | null {
    const fill = Number(this.config.FILL_PASS_MIN);
    const nata = Number(this.config.NATA_PASS_MAX);

    if (!['auto', 'basler', 'usb'].includes(
      this.config.CAMERA_SOURCE
    )) {
      return 'Select a valid camera source.';
    }

    if (!Number.isFinite(fill) || fill < 0 || fill > 1) {
      return 'Minimum fill score must be between 0 and 1.';
    }

    if (!Number.isFinite(nata) || nata < 0 || nata > 1) {
      return 'Maximum nata score must be between 0 and 1.';
    }

    if (
      this.config.CAMERA_SOURCE === 'usb' &&
      (
        !Number.isInteger(Number(this.config.USB_CAMERA_INDEX)) ||
        Number(this.config.USB_CAMERA_INDEX) < 0
      )
    ) {
      return 'USB camera index must be a non-negative integer.';
    }

    return null;
  }

  // ==========================================
  // RUN HISTORY
  // ==========================================

  private loadRunHistory(): void {
    /*
     * CLAUDE.md does not define a run-history API endpoint.
     * Do not invent one. Populate recentRuns when a dedicated
     * history endpoint is added to the backend.
     */
  }

  async searchRuns(): Promise<void> {
    if (
      this.runFilter.fromDate &&
      this.runFilter.toDate &&
      this.runFilter.fromDate > this.runFilter.toDate
    ) {
      this.showError('From Date cannot be after To Date.');
      return;
    }

    /*
     * Run history requires a dedicated backend endpoint.
     * The current API contract only defines inspection status
     * and console logs, not historical run queries.
     */
    this.loadingRuns = true;

    try {
      await this.checkInspectionStatus();

      this.showError(
        'Run-history search requires a history endpoint in the FastAPI service.'
      );
    } finally {
      this.loadingRuns = false;
    }
  }

  clearRunFilters(): void {
    this.runFilter = {
      runId: '',
      fromDate: null,
      toDate: null
    };

    this.loadRunHistory();
  }

  getRunSeverity(
    status: string
  ): 'success' | 'info' | 'warning' | 'danger' {
    switch (String(status).toUpperCase()) {
      case 'COMPLETED':
      case 'SUCCESS':
        return 'success';

      case 'PROCESSING':
      case 'RUNNING':
      case 'STARTING':
        return 'info';

      case 'COMPLETED_WITH_ERRORS':
      case 'STOPPING':
        return 'warning';

      case 'FAILED':
      case 'ERROR':
        return 'danger';

      default:
        return 'info';
    }
  }

  viewRun(run: InspectionRun): void {
    this.selectedRun = run;
    this.runDialogVisible = true;
  }

  // ==========================================
  // BOTTLE CAPTURES
  // ==========================================

  async loadCaptures(): Promise<void> {
    if (this.loadingCaptures) {
      return;
    }

    this.loadingCaptures = true;
    this.clearCaptureImageUrls();

    try {
      const response: any = await this.post(
        '/review/captures',
        {
          dataset: this.captureFilter.dataset || 'dataset',
          session: this.captureFilter.session || null,
          only_unreviewed: this.captureFilter.onlyUnreviewed
        }
      );

      const rows: any[] = Array.isArray(response)
        ? response
        : response.captures ?? response.items ?? [];

      this.captures = rows.map((item: any) => {
        const meta = item.metadata ?? item.meta ?? item;

        const review = meta.review ?? item.review ?? null;

        const verdict = String(
          meta.machine_verdict ??
          meta.verdict ??
          item.machineVerdict ??
          item.verdict ??
          'UNKNOWN'
        ).toUpperCase();

        return {
          stem: String(
            item.stem ??
            item.filename ??
            meta.stem ??
            ''
          ),
          imageUrl: undefined,
          machineVerdict: verdict,
          fillPercent: this.safeNumber(
            meta.fill_percent ??
            meta.fillPercent ??
            meta.fill ??
            item.fillPercent
          ),
          nataPercent: this.safeNumber(
            meta.nata_percent ??
            meta.nataPercent ??
            meta.nata ??
            item.nataPercent
          ),
          reviewed: !!review,
          boxesWrong: !!review?.boxes_wrong,
          notes: review?.notes ?? '',
          detections: item.detections ?? meta.detections ?? [],
          metadata: meta
        } as BottleCapture;
      }).filter(capture => !!capture.stem);

      /*
       * Images are fetched through the documented image endpoint.
       * A missing image does not discard the capture metadata.
       */
      await Promise.all(
        this.captures.map(capture => this.loadCaptureImage(capture))
      );

      this.updateRetrainingStats();
    } catch (error) {
      this.showError(this.getErrorMessage(error));
    } finally {
      this.loadingCaptures = false;
    }
  }

  private async loadCaptureImage(
    capture: BottleCapture
  ): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.http.get(
          `${this.apiUrl}/review/image/${encodeURIComponent(capture.stem)}`,
          { responseType: 'blob' }
        )
      );

      if (this.destroyed) {
        return;
      }

      capture.imageUrl = URL.createObjectURL(response);
    } catch {
      capture.imageUrl = undefined;
    }
  }

  private clearCaptureImageUrls(): void {
    for (const capture of this.captures) {
      if (capture.imageUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(capture.imageUrl);
      }
    }
  }

  reviewCapture(capture: BottleCapture): void {
    this.selectedCapture = capture;
    this.reviewNotes = capture.notes ?? '';
    this.captureDialogVisible = true;
  }

  async submitCaptureReview(
    machineRight: boolean,
    boxesWrong: boolean
  ): Promise<void> {
    if (!this.selectedCapture || this.submittingReview) {
      return;
    }

    this.submittingReview = true;

    try {
      await this.post('/review/verdict', {
        dataset: this.captureFilter.dataset || 'dataset',
        stem: this.selectedCapture.stem,
        machine_right: machineRight,
        boxes_wrong: boxesWrong,
        notes: this.reviewNotes.trim()
      });

      this.showSuccess('Bottle review saved successfully.');

      this.captureDialogVisible = false;

      await this.loadCaptures();
      await this.loadRetrainingReport();
    } catch (error) {
      this.showError(this.getErrorMessage(error));
    } finally {
      this.submittingReview = false;
    }
  }

  async clearCaptureReview(capture: BottleCapture): Promise<void> {
    try {
      await this.post('/review/clear', {
        dataset: this.captureFilter.dataset || 'dataset',
        stem: capture.stem
      });

      this.showSuccess('Bottle review cleared.');

      await this.loadCaptures();
      await this.loadRetrainingReport();
    } catch (error) {
      this.showError(this.getErrorMessage(error));
    }
  }

  async openRunCaptures(run: InspectionRun): Promise<void> {
    this.runDialogVisible = false;
    this.captureFilter.session = run.runId;

    this.activeTabIndex = 2;
    await this.loadCaptures();
  }

  // ==========================================
  // RETRAINING / REPORT
  // ==========================================

  async loadRetrainingReport(): Promise<void> {
    try {
      const response: any = await this.post(
        '/review/report',
        {
          dataset: this.captureFilter.dataset || 'dataset',
          session: this.captureFilter.session || null
        }
      );

      const stats = response.stats ?? response;

      this.retrainingStats = {
        confirmed: this.safeNumber(
          stats.confirmed ?? stats.correct
        ),
        wrong: this.safeNumber(
          stats.wrong ??
          (
            this.safeNumber(stats.false_pass) +
            this.safeNumber(stats.false_fail)
          )
        ),
        relabel: this.safeNumber(
          stats.relabel ?? stats.detection_error
        )
      };
    } catch (error) {
      console.warn(
        'Could not load retraining report:',
        this.getErrorMessage(error)
      );
    }
  }

  private updateRetrainingStats(): void {
    this.retrainingStats = {
      confirmed: this.captures.filter(
        capture =>
          capture.reviewed &&
          !capture.boxesWrong &&
          capture.metadata?.review?.machine_right === true
      ).length,

      wrong: this.captures.filter(
        capture =>
          capture.reviewed &&
          !capture.boxesWrong &&
          capture.metadata?.review?.machine_right === false
      ).length,

      relabel: this.captures.filter(
        capture =>
          capture.reviewed && capture.boxesWrong
      ).length
    };
  }

  async exportRetrainingSet(): Promise<void> {
    if (this.exportingDataset) {
      return;
    }

    this.exportingDataset = true;

    try {
      const response: any = await this.post(
        '/review/export',
        {
          dataset: this.captureFilter.dataset || 'dataset',
          include_confirmed: this.includeConfirmed
        }
      );

      this.showSuccess(
        response.message ||
        'Retraining dataset export completed.'
      );

      await this.loadRetrainingReport();
    } catch (error) {
      this.showError(this.getErrorMessage(error));
    } finally {
      this.exportingDataset = false;
    }
  }
}
