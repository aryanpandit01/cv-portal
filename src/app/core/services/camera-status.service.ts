import { Injectable } from '@angular/core';
import { Observable, of, timer } from 'rxjs';
import { catchError, map, shareReplay, switchMap } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { APP_LABELS, SharedCameraStatus } from '../models/hector.models';
import { HectorApiService } from './hector-api.service';

export interface CameraStatusView {
  /** false = could not read the shared status (Hector API or database down). */
  available: boolean;
  error?: string;
  cameras: CameraChip[];
}

export interface CameraChip {
  key: string; // basler:0
  label: string; // "Basler 0 · in use by Hector inspection"
  severity: 'success' | 'warning' | 'danger' | 'info';
  state: SharedCameraStatus['state'];
  ownerApp: string | null;
  tooltip: string;
  raw: SharedCameraStatus;
}

/**
 * Polls the SHARED camera status (shared.v_camera_status, written by both the
 * inspection script and the diagnostics API) through the Hector API.
 * One poll loop for the whole app, however many components subscribe.
 */
@Injectable({ providedIn: 'root' })
export class CameraStatusService {
  readonly status$: Observable<CameraStatusView> = timer(0, environment.cameraStatusPollMs || 5000).pipe(
    switchMap(() =>
      this.api.cameraStatus().pipe(
        map((rows: SharedCameraStatus[]): CameraStatusView => ({ available: true, cameras: rows.map(toChip) })),
        catchError((err: any) =>
          of<CameraStatusView>({ available: false, error: err?.error?.error || err?.message, cameras: [] })),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  constructor(private api: HectorApiService) {}
}

export function appLabel(app: string | null | undefined): string {
  return app ? APP_LABELS[app] ?? app : 'unknown';
}

export function toChip(s: SharedCameraStatus): CameraChip {
  const name = `${s.source_type === 'basler' ? 'Basler' : 'Webcam'} ${s.device_index}`;
  const since = s.acquired_at ? new Date(s.acquired_at).toLocaleTimeString() : '';
  if (s.state === 'in_use') {
    return {
      key: s.device_key, state: s.state, ownerApp: s.owner_app, raw: s,
      label: `${name} · ${appLabel(s.owner_app)}`,
      severity: s.owner_app === 'hector-inspection' ? 'info' : 'warning',
      tooltip: `In use by ${appLabel(s.owner_app)} (${s.purpose ?? '?'}) on ${s.owner_host ?? '?'}` +
        (since ? ` since ${since}` : '') + (s.serial_number ? ` · SN ${s.serial_number}` : ''),
    };
  }
  if (s.state === 'stale') {
    return {
      key: s.device_key, state: s.state, ownerApp: s.owner_app, raw: s,
      label: `${name} · no heartbeat`, severity: 'danger',
      tooltip: `${appLabel(s.owner_app)} stopped sending heartbeats ${s.heartbeat_age_s ?? '?'} s ago ` +
        `(crashed?). The next application to open the camera takes it over.`,
    };
  }
  return {
    key: s.device_key, state: s.state, ownerApp: s.owner_app, raw: s,
    label: `${name} · free`, severity: 'success',
    tooltip: s.owner_app ? `Last used by ${appLabel(s.owner_app)} (${s.purpose ?? '?'})` : 'Never used',
  };
}
