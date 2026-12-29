import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  CamerasResponse,
  CheckName,
  GoldenCalibrateRequest,
  GoldenCalibrateResponse,
  GoldenSessionCaptureResponse,
  GoldenSessionPreviewResponse,
  GoldenSessionStartRequest,
  GoldenSessionStartResponse,
  GoldenStatusResponse,
  HealthResponse,
  LiveMessage,
  LiveStreamConfig,
  ReportDetailResponse,
  ReportListResponse,
  RunChecksRequest,
  RunChecksResponse,
} from '../models/camdiag.models';
import { SharedCameraStatus } from '../models/hector.models';

/**
 * HTTP + WebSocket client for the Camera Diagnostics API (default port 8000).
 * Every endpoint is POST with a JSON body (nothing on the URL), as the API defines.
 */
@Injectable({ providedIn: 'root' })
export class CamdiagApiService {
  private readonly base = environment.camdiagApiUrl;

  constructor(private http: HttpClient) {}

  health(): Observable<HealthResponse> {
    return this.http.post<HealthResponse>(`${this.base}/health`, {});
  }

  cameras(): Observable<CamerasResponse> {
    return this.http.post<CamerasResponse>(`${this.base}/cameras`, {});
  }

  /** Shared camera status as seen by the diagnostics API (same table as the Hector API). */
  cameraStatus(): Observable<{ enabled: boolean; cameras: SharedCameraStatus[] }> {
    return this.http.post<{ enabled: boolean; cameras: SharedCameraStatus[] }>(`${this.base}/camera-status`, {});
  }

  runChecks(body: RunChecksRequest): Observable<RunChecksResponse> {
    return this.http.post<RunChecksResponse>(`${this.base}/checks/run`, body);
  }

  testImages(files: File[], checks: CheckName[] | null, useGolden: boolean): Observable<RunChecksResponse> {
    const form = new FormData();
    files.forEach((f) => form.append('files', f, f.name));
    if (checks && checks.length) form.append('checks', checks.join(','));
    form.append('use_golden', String(useGolden));
    form.append('frame_encoding', 'base64');
    return this.http.post<RunChecksResponse>(`${this.base}/checks/test-image`, form);
  }

  goldenStatus(): Observable<GoldenStatusResponse> {
    return this.http.post<GoldenStatusResponse>(`${this.base}/golden/status`, {});
  }

  goldenCalibrate(body: GoldenCalibrateRequest): Observable<GoldenCalibrateResponse> {
    return this.http.post<GoldenCalibrateResponse>(`${this.base}/golden/calibrate`, body);
  }

  goldenSessionStart(body: GoldenSessionStartRequest): Observable<GoldenSessionStartResponse> {
    return this.http.post<GoldenSessionStartResponse>(`${this.base}/golden/session/start`, body);
  }

  goldenSessionPreview(sessionId: string): Observable<GoldenSessionPreviewResponse> {
    return this.http.post<GoldenSessionPreviewResponse>(`${this.base}/golden/session/preview`, { session_id: sessionId });
  }

  goldenSessionCapture(sessionId: string): Observable<GoldenSessionCaptureResponse> {
    return this.http.post<GoldenSessionCaptureResponse>(`${this.base}/golden/session/capture`, { session_id: sessionId });
  }

  goldenSessionFinish(sessionId: string): Observable<GoldenCalibrateResponse> {
    return this.http.post<GoldenCalibrateResponse>(`${this.base}/golden/session/finish`, { session_id: sessionId });
  }

  goldenSessionCancel(sessionId: string): Observable<{ session_id: string; cancelled: boolean }> {
    return this.http.post<{ session_id: string; cancelled: boolean }>(`${this.base}/golden/session/cancel`,
      { session_id: sessionId });
  }

  /** page is 1-based (API contract). */
  reports(page: number, pageSize: number): Observable<ReportListResponse> {
    return this.http.post<ReportListResponse>(`${this.base}/reports/list`, { page, page_size: pageSize });
  }

  report(reportId: string): Observable<ReportDetailResponse> {
    return this.http.post<ReportDetailResponse>(`${this.base}/reports/get`, { report_id: reportId });
  }

  /**
   * Opens WebSocket /live/stream, sends the config as the FIRST message and
   * emits every server message. Unsubscribing closes the socket (the API then
   * releases the camera). Use `send()` on the returned handle for actions.
   */
  liveStream(config: LiveStreamConfig): LiveStreamHandle {
    return new LiveStreamHandle(this.wsUrl('/live/stream'), config);
  }

  private wsUrl(path: string): string {
    if (environment.camdiagWsUrl) return environment.camdiagWsUrl.replace(/\/$/, '') + path;
    const base = environment.camdiagApiUrl;
    if (/^https?:\/\//.test(base)) return base.replace(/^http/, 'ws').replace(/\/$/, '') + path;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${base.replace(/\/$/, '')}${path}`;
  }
}

export class LiveStreamHandle {
  readonly messages$: Observable<LiveMessage>;
  private socket: WebSocket | null = null;

  constructor(url: string, config: LiveStreamConfig) {
    this.messages$ = new Observable<LiveMessage>((sub) => {
      const ws = new WebSocket(url);
      this.socket = ws;
      ws.onopen = () => ws.send(JSON.stringify(config));
      ws.onmessage = (ev) => {
        try {
          sub.next(JSON.parse(ev.data) as LiveMessage);
        } catch {
          sub.next({ type: 'error', error: 'Unreadable message from server' });
        }
      };
      ws.onerror = () => sub.error(new Error(`Live stream connection failed (${url})`));
      ws.onclose = (ev) => {
        if (ev.code === 4409) sub.error(new Error(ev.reason || 'Camera is busy (409)'));
        else sub.complete();
      };
      return () => {
        this.socket = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
      };
    });
  }

  /** {"action": "save" | "pause" | "resume" | "detail" | "info" | "stop"} */
  send(action: string, value?: boolean): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(value === undefined ? { action } : { action, value }));
    }
  }
}

