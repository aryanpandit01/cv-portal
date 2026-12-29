
import { Component, OnInit } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { MessageService } from 'primeng/api';

interface InspectionArtifacts {
  image?: string;
  heatmap?: string;
  overlay?: string;
  thumbnail?: string;
}

interface HeatField {
  peak_intensity?: number | null;
  mean_intensity?: number | null;
  hot_area_fraction?: number | null;
  peak_x_fraction?: number | null;
  peak_y_fraction?: number | null;
}

interface ReviewInfo {
  reviewer?: string;
  verdict?: string;
  corrected_defect_class?: string;
  comment?: string;
  reviewed_at?: string;
}

interface InspectionRecord {
  record_id: string;
  result: string;
  captured_at?: string;
  stored_at?: string;
  primary_defect_class?: string | null;
  reject_reason?: string | null;
  reject_reason_code?: string | null;
  confidence?: number | null;
  severity?: string | null;
  localization?: string;
  detections_above_threshold?: number;
  image_width?: number;
  image_height?: number;
  artifacts?: InspectionArtifacts;
  heat_field?: HeatField;
  context?: any;
  model?: any;
  review?: ReviewInfo | null;
  review_history?: string;
  [key: string]: any;
}

interface InspectionListResponse {
  status: string;
  total: number;
  limit: number;
  offset: number;
  records: InspectionRecord[];
}

@Component({
  selector: 'app-store-image-heatmap',
  templateUrl: './store-image-heatmap.component.html',
  styleUrls: ['./store-image-heatmap.component.scss']
})
export class StoreImageHeatmapComponent implements OnInit {

  // Replace with your environment-configured URL.
  // In production, prefer an authenticated application backend proxy.
  apiBaseUrl = 'http://localhost:8000';

  private readonly apiPath = '/api/v1';

  records: InspectionRecord[] = [];
  selectedRecord: InspectionRecord | null = null;

  loading = false;
  reviewSubmitting = false;
  detailDialogVisible = false;

  totalRecords = 0;
  pageSize = 10;
  pageOffset = 0;

  activeArtifact = 'overlay';

  filters: any = this.createEmptyFilters();

  reviewForm = {
    reviewer: '',
    verdict: '',
    corrected_defect_class: '',
    comment: ''
  };

  resultOptions = [
    { label: 'Accepted (OK)', value: 'OK' },
    { label: 'Rejected (NG)', value: 'NG' }
  ];

  reviewOptions = [
    { label: 'Confirmed', value: 'confirmed' },
    { label: 'False Reject', value: 'false_reject' },
    { label: 'Missed Defect', value: 'missed_defect' },
    { label: 'Unclear', value: 'unclear' }
  ];

  artifactOptions = [
    { label: 'Overlay', value: 'overlay', icon: 'pi pi-clone' },
    { label: 'Heatmap', value: 'heatmap', icon: 'pi pi-chart-bar' },
    { label: 'Original Image', value: 'image', icon: 'pi pi-image' },
    { label: 'Thumbnail', value: 'thumbnail', icon: 'pi pi-stop' }
  ];

  constructor(
    private http: HttpClient,
    private messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.loadInspections();
  }

  get rejectedCount(): number {
    return this.records.filter(record => record.result === 'NG').length;
  }

  get acceptedCount(): number {
    return this.records.filter(record => record.result === 'OK').length;
  }

  get pendingReviewCount(): number {
    return this.records.filter(record =>
      record.result === 'NG' &&
      !(
        record.review?.verdict ||
        record['review_verdict']
      )
    ).length;
  }

  private createEmptyFilters(): any {
    return {
      search: '',
      line_id: '',
      station_id: '',
      result: null,
      defect_class: '',
      sku: '',
      dateFrom: null,
      dateTo: null
    };
  }

  private get apiUrl(): string {
    return `${this.apiBaseUrl.replace(/\/+$/, '')}${this.apiPath}`;
  }

  /**
   * Fetch paginated inspection history.
   * API: GET /api/v1/inspections
   */
  loadInspections(): void {
    this.loading = true;

    let params = new HttpParams()
      .set('limit', String(this.pageSize))
      .set('offset', String(this.pageOffset))
      .set('order', 'desc');

    const queryFilters: { [key: string]: string } = {
      search: this.filters.search,
      line_id: this.filters.line_id,
      station_id: this.filters.station_id,
      result: this.filters.result,
      defect_class: this.filters.defect_class,
      sku: this.filters.sku
    };

    Object.keys(queryFilters).forEach(key => {
      const value = queryFilters[key];

      if (value !== null && value !== undefined && value.trim() !== '') {
        params = params.set(key, value.trim());
      }
    });

    if (this.filters.dateFrom instanceof Date) {
      params = params.set(
        'date_from',
        this.formatDateStart(this.filters.dateFrom)
      );
    }

    if (this.filters.dateTo instanceof Date) {
      // The API compares captured_at as a string.
      // Use the next day's start as the exclusive upper boundary.
      params = params.set(
        'date_to',
        this.formatDateEndExclusive(this.filters.dateTo)
      );
    }

    this.http.get<InspectionListResponse>(
      `${this.apiUrl}/inspections`,
      { params }
    ).subscribe({
      next: response => {
        this.records = response.records || [];
        this.totalRecords = response.total || 0;
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.showError(
          'Unable to load inspections',
          this.getErrorMessage(error)
        );
      }
    });
  }

  applyFilters(): void {
    this.pageOffset = 0;
    this.loadInspections();
  }

  clearFilters(): void {
    this.filters = this.createEmptyFilters();
    this.pageOffset = 0;
    this.loadInspections();
  }

  onPageChange(event: any): void {
    const newSize = event.rows || this.pageSize;
    const newOffset = event.first ?? 0;

    if (
      newSize === this.pageSize &&
      newOffset === this.pageOffset
    ) {
      return;
    }

    this.pageSize = newSize;
    this.pageOffset = newOffset;
    this.loadInspections();
  }

  /**
   * Fetch the complete record before showing its evidence.
   * API: GET /api/v1/inspections/{recordId}
   */
  openRecord(
    record: InspectionRecord,
    artifact: string = 'overlay'
  ): void {
    this.activeArtifact = artifact;
    this.detailDialogVisible = true;
    this.selectedRecord = record;

    this.resetReviewForm();

    this.http.get<any>(
      `${this.apiUrl}/inspections/${encodeURIComponent(record.record_id)}`
    ).subscribe({
      next: response => {
        this.selectedRecord = response.record || record;
        this.populateReviewForm();
      },
      error: error => {
        this.showError(
          'Unable to load inspection details',
          this.getErrorMessage(error)
        );
      }
    });
  }

  closeRecord(): void {
    this.detailDialogVisible = false;
    this.selectedRecord = null;
    this.activeArtifact = 'overlay';
    this.resetReviewForm();
  }

  setActiveArtifact(artifact: string): void {
    if (
      this.selectedRecord &&
      this.hasArtifact(this.selectedRecord, artifact)
    ) {
      this.activeArtifact = artifact;
    }
  }

  hasArtifact(
    record: InspectionRecord,
    artifact: string
  ): boolean {
    return !!record.artifacts?.[artifact as keyof InspectionArtifacts];
  }

  /**
   * Artifact paths are returned by the service.
   * Preserve their path and resolve relative URLs against the API host.
   */
  getArtifactUrl(
    record: InspectionRecord,
    artifact: string
  ): string {
    const artifactPath =
      record.artifacts?.[artifact as keyof InspectionArtifacts];

    if (!artifactPath) {
      return '';
    }

    if (/^https?:\/\//i.test(artifactPath)) {
      return artifactPath;
    }

    const baseUrl = this.apiBaseUrl.replace(/\/+$/, '');
    const path = artifactPath.startsWith('/')
      ? artifactPath
      : `/${artifactPath}`;

    return `${baseUrl}${path}`;
  }

  getResultSeverity(
    result: string
  ): 'success' | 'danger' | 'warning' | 'info' {
    switch (result) {
      case 'OK':
        return 'success';
      case 'NG':
        return 'danger';
      default:
        return 'info';
    }
  }

  /**
   * Submit a human review.
   * API: POST /api/v1/inspections/{recordId}/review
   */
  submitReview(): void {
    if (!this.selectedRecord || this.reviewSubmitting) {
      return;
    }

    const reviewer = this.reviewForm.reviewer.trim();
    const verdict = this.reviewForm.verdict;

    if (!reviewer || !verdict) {
      this.showError(
        'Validation error',
        'Reviewer ID and review verdict are required.'
      );
      return;
    }

    const allowedVerdicts = [
      'confirmed',
      'false_reject',
      'missed_defect',
      'unclear'
    ];

    if (!allowedVerdicts.includes(verdict)) {
      this.showError(
        'Validation error',
        'Please select a valid review verdict.'
      );
      return;
    }

    const payload: any = {
      reviewer,
      verdict
    };

    const correctedClass =
      this.reviewForm.corrected_defect_class.trim();

    const comment = this.reviewForm.comment.trim();

    if (correctedClass) {
      payload.corrected_defect_class = correctedClass;
    }

    if (comment) {
      payload.comment = comment;
    }

    this.reviewSubmitting = true;

    this.http.post<any>(
      `${this.apiUrl}/inspections/${encodeURIComponent(
        this.selectedRecord.record_id
      )}/review`,
      payload
    ).subscribe({
      next: response => {
        if (response.record) {
          this.selectedRecord = response.record;
        }

        this.reviewSubmitting = false;

        this.messageService.add({
          severity: 'success',
          summary: 'Review submitted',
          detail: 'The human review has been saved successfully.'
        });

        // Refresh the table projection to update review status.
        this.loadInspections();
        this.populateReviewForm();
      },
      error: error => {
        this.reviewSubmitting = false;

        this.showError(
          'Unable to submit review',
          this.getErrorMessage(error)
        );
      }
    });
  }

  private populateReviewForm(): void {
    const review = this.selectedRecord?.review;

    if (!review) {
      return;
    }

    this.reviewForm = {
      reviewer: review.reviewer || '',
      verdict: review.verdict || '',
      corrected_defect_class:
        review.corrected_defect_class || '',
      comment: review.comment || ''
    };
  }

  private resetReviewForm(): void {
    this.reviewForm = {
      reviewer: '',
      verdict: '',
      corrected_defect_class: '',
      comment: ''
    };
  }

  private formatDateStart(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}T00:00:00`;
  }

  private formatDateEndExclusive(date: Date): string {
    const nextDay = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() + 1
    );

    return this.formatDateStart(nextDay);
  }

  private getErrorMessage(error: any): string {
    const body = error?.error;

    if (body?.message) {
      return body.message;
    }

    if (body?.detail && Array.isArray(body.detail)) {
      return body.detail
        .map((item: any) => {
          const location = Array.isArray(item.loc)
            ? item.loc.join('.')
            : '';

          return location
            ? `${location}: ${item.msg || 'Invalid value'}`
            : item.msg || 'Invalid request';
        })
        .join('; ');
    }

    if (typeof body === 'string' && body.trim()) {
      return body;
    }

    if (error?.status === 0) {
      return 'The AI service is unreachable. Check the API URL and backend connectivity.';
    }

    return 'An unexpected error occurred. Please try again.';
  }

  private showError(
    summary: string,
    detail: string
  ): void {
    this.messageService.add({
      severity: 'error',
      summary,
      detail,
      life: 5000
    });
  }
}
