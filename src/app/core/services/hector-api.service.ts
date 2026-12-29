import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpErrorResponse,
  HttpParams,
} from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  ActiveBatch,
  BatchSummary,
  BottleDetail,
  BottleList,
  DailyResponse,
  DayRow,
  QcSettings,
  SharedCameraStatus,
  WeekRow,
} from '../models/hector.models';

import {
  mockActiveBatch,
  mockBatches,
  mockBottleDetail,
  mockBottleImageUrl,
  mockBottleList,
  mockCameraStatus,
  mockDaily,
  mockDays,
  mockSaveSettings,
  mockSetActiveBatch,
  mockSettings,
  mockWeeks,
} from '../mock/hector-dashboard-data.mock';
import { of, throwError } from 'rxjs';

/** HTTP client for hector_api (Hector QC dashboard API, default port 8100). */
@Injectable({ providedIn: 'root' })
export class HectorApiService {
  // Inside HectorApiService:
  private readonly useMockData = true;

  private readonly base = `${environment.hectorApiUrl}/api`;

  constructor(private http: HttpClient) {}

  /** '' / null batch = all batches. */
  private params(
    values: Record<string, string | number | boolean | null | undefined>,
  ): HttpParams {
    let p = new HttpParams();
    Object.entries(values).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
    });
    return p;
  }

  health(): Observable<{
    status: string;
    database: boolean;
    error: string | null;
  }> {
    return this.http.get<{
      status: string;
      database: boolean;
      error: string | null;
    }>(`${this.base}/health`);
  }

  qcSettings(): Observable<QcSettings> {
    return this.useMockData
      ? of(mockSettings())
      : this.http.get<QcSettings>(`${this.base}/qc-settings`);
  }

  saveQcSettings(s: QcSettings): Observable<QcSettings> {
    return this.useMockData
      ? of(mockSaveSettings(s))
      : this.http.put<QcSettings>(`${this.base}/qc-settings`, s);
  }

  batches(): Observable<BatchSummary[]> {
    return this.useMockData
      ? of(mockBatches())
      : this.http.get<BatchSummary[]>(`${this.base}/batches`);
  }

  activeBatch(): Observable<ActiveBatch> {
    return this.useMockData
      ? of(mockActiveBatch())
      : this.http.get<ActiveBatch>(`${this.base}/batches/active`);
  }

  setActiveBatch(batchNo: string): Observable<ActiveBatch> {
    return this.useMockData
      ? of(mockSetActiveBatch(batchNo))
      : this.http.post<ActiveBatch>(`${this.base}/batches/active`, {
          batch_no: batchNo,
        });
  }

  daily(batch: string | null, date: string): Observable<DailyResponse> {
    return this.useMockData
      ? of(mockDaily(date, batch))
      : this.http.get<DailyResponse>(`${this.base}/dashboard/daily`, {
          params: this.params({ batch, date }),
        });
  }

  days(batch: string | null, start: string, end: string): Observable<DayRow[]> {
    return this.useMockData
      ? of(mockDays(batch, start, end))
      : this.http.get<DayRow[]>(`${this.base}/dashboard/days`, {
          params: this.params({ batch, start, end }),
        });
  }

  weeks(
    batch: string | null,
    start: string,
    end: string,
  ): Observable<WeekRow[]> {
    return this.useMockData
      ? of(mockWeeks(batch, start, end))
      : this.http.get<WeekRow[]>(`${this.base}/dashboard/weeks`, {
          params: this.params({ batch, start, end }),
        });
  }

  bottles(
    batch: string | null,
    start: string,
    end: string,
    failOnly: boolean,
    limit = 500,
    offset = 0,
  ): Observable<BottleList> {
    return this.useMockData
      ? of(mockBottleList(batch, start, end, failOnly, limit, offset))
      : this.http.get<BottleList>(`${this.base}/bottles`, {
          params: this.params({
            batch,
            start,
            end,
            fail_only: failOnly,
            limit,
            offset,
          }),
        });
  }

  bottle(uuid: string): Observable<BottleDetail> {
    if (this.useMockData) {
      const detail = mockBottleDetail(uuid);
      return detail
        ? of(detail)
        : throwError(() => new Error(`Mock bottle not found: ${uuid}`));
    }

    return this.http.get<BottleDetail>(
      `${this.base}/bottles/${encodeURIComponent(uuid)}`,
    );
  }

  bottleImageUrl(uuid: string): string {
    return this.useMockData
      ? mockBottleImageUrl(uuid)
      : `${this.base}/bottles/${encodeURIComponent(uuid)}/image`;
  }

  cameraStatus(): Observable<SharedCameraStatus[]> {
    return this.useMockData
      ? of(mockCameraStatus())
      : this.http.get<SharedCameraStatus[]>(`${this.base}/camera-status`);
  }
}

/** `{"error": "..."}` from either API, or a readable fallback. */
export function apiErrorMessage(
  err: unknown,
  fallback = 'Request failed',
): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as
      | { error?: string; detail?: unknown }
      | string
      | null;
    if (body && typeof body === 'object' && typeof body.error === 'string')
      return body.error;
    if (body && typeof body === 'object' && body.detail)
      return JSON.stringify(body.detail);
    if (err.status === 0)
      return `${fallback}: API not reachable (${err.url ?? 'unknown url'})`;
    return `${fallback}: HTTP ${err.status} ${err.statusText}`;
  }
  return err instanceof Error ? err.message : fallback;
}
