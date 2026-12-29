import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription, forkJoin, timer } from 'rxjs';
import { QcSettings, BottleRow, BottleDetail, DayRow, WeekRow } from 'src/app/core/models/hector.models';
import { HectorApiService, apiErrorMessage } from 'src/app/core/services/hector-api.service';
import { environment } from 'src/environments/environment';


interface BatchOption {
  label: string;
  value: string;
}

interface WeeklyRow {
  date: string;
  dow: string;
  total: number;
  pass: number;
  fail: number;
  passPct: number;
  alert: boolean;
}

interface MonthlyRow {
  label: string;
  range: string;
  rangeStart: string;
  rangeEnd: string;
  total: number;
  pass: number;
  fail: number;
  passPct: number;
  alerts: number;
}

const ALL = 'ALL';
const TAB_DAILY = 0;
const TAB_WEEKLY = 1;
const TAB_MONTHLY = 2;
const TAB_CAMERA = 3;

/**
 * Nata de Coco QC dashboard. All data comes from the Hector API (PostgreSQL),
 * written by the inspection script. Tab 4 embeds Camera Diagnostics.
 *
 * Date filter rules:
 *   Daily   -> the End date (else Start date, else today)
 *   Weekly  -> Start..End if both are set; only Start = 7 days from Start;
 *              otherwise the 7 days ending on End (or today)
 *   Monthly -> same with 28 days, grouped into ISO weeks (Monday start)
 */
@Component({
  selector: 'app-hector-dashboard',
  templateUrl: './hector-dashboard.component.html',
  styleUrls: ['./hector-dashboard.component.scss'],
})
export class HectorDashboardComponent implements OnInit, OnDestroy {

// ── flavour selection ───────────────────────────────────────
flavourOptions = [
  { label: 'Lychee', value: 'Lychee' },
  { label: 'Orange', value: 'Orange' },
  { label: 'Mixed Berry', value: 'Mixed Berry' },
  { label: 'Kiwi', value: 'Kiwi' },
  { label: 'Mango', value: 'Mango' },
  { label: 'Guava', value: 'Guava' },
];

selectedFlavour = 'Lychee';

  // ── filters ───────────────────────────────────────────────────────────
  startDate: Date | null = new Date();
  endDate: Date | null = new Date();
  today: Date = new Date();
  batchOptions: BatchOption[] = [{ label: 'All batches', value: ALL }];
  selectedBatch = ALL;
  activeTabIndex = TAB_DAILY;
  failOnly = false;

  // ── line batch (operator) ─────────────────────────────────────────────
  activeBatchNo = '';
  newBatchNo = '';
  savingBatch = false;

  // ── QC settings ───────────────────────────────────────────────────────
  threshold = 20;
  rulesText = '';
  settings: QcSettings | null = null;
  settingsDraft: QcSettings | null = null;
  showSettings = false;
  savingSettings = false;

  // ── view state ────────────────────────────────────────────────────────
  loading = false;
  errorMessage = '';
  lastUpdated: Date | null = null;
  cameraTabVisited = false;

  kpis = {
    total: 0,
    pass: 0,
    fail: 0,
    passPct: 0,
    failPct: 0,
    scope: '',
    alertText: '',
    isAlert: false,
  };
  dailyDate = '';
  dailyRows: BottleRow[] = [];
  dailyBottleCount = 0;
  weeklyRows: WeeklyRow[] = [];
  monthlyRows: MonthlyRow[] = [];
  weeklyMeta = '';
  monthlyMeta = '';

  dailyHourChartData: any;
  dailyFillChartData: any;
  weeklyBarChartData: any;
  weeklyPassChartData: any;
  monthlyBarChartData: any;
  monthlyPassChartData: any;

  barChartOptions: any;
  lineChartOptions: any;

  // ── bottle detail dialog ──────────────────────────────────────────────
  showBottle = false;
  bottle: BottleDetail | null = null;
  bottleImageUrl = '';
  bottleImageSize = { w: 0, h: 0 };
  bottleError = '';

  private renderSub?: Subscription;
  private refreshSub?: Subscription;

  constructor(private api: HectorApiService) {}

  ngOnInit(): void {
    this.configureCharts();
    this.loadBatches(true);
    this.loadSettings();
    if (environment.dailyRefreshMs > 0) {
      this.refreshSub = timer(environment.dailyRefreshMs, environment.dailyRefreshMs).subscribe(() => {
        // live line: keep the Daily tab fresh while it shows today
        if (this.activeTabIndex === TAB_DAILY && this.dailyDate === this.iso(new Date()) && !this.loading) {
          this.render(true);
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.renderSub?.unsubscribe();
    this.refreshSub?.unsubscribe();
  }

  // ── labels ────────────────────────────────────────────────────────────
  get activeViewLabel(): string {
    return ['Daily', 'Weekly', 'Monthly', 'Camera Diagnostics'][this.activeTabIndex] || 'Daily';
  }

  get selectedBatchLabel(): string {
    return this.selectedBatch === ALL ? 'All batches' : this.selectedBatch;
  }

  get isCameraTab(): boolean {
    return this.activeTabIndex === TAB_CAMERA;
  }

  // ── events (names kept from the original component) ───────────────────
  onDateFilterChange(): void {
    if (this.startDate && this.endDate && this.startDate > this.endDate) {
      this.endDate = null;
    }
    this.render();
  }

  clearDates(): void {
    this.startDate = null;
    this.endDate = null;
    this.render();
  }

  onBatchChange(): void {
    this.render();
  }

  onTabChange(index: number): void {
    this.activeTabIndex = index;
    this.failOnly = false;
    if (index === TAB_CAMERA) {
      this.cameraTabVisited = true; // created once, kept alive (live streams / wizard survive tab switches)
      return;
    }
    this.render();
  }

  refreshDailyTable(): void {
    this.loadDailyTable();
  }

  refresh(): void {
    this.loadBatches(false);
    this.loadSettings();
    this.render();
  }

  // ── batches ───────────────────────────────────────────────────────────
  private loadBatches(firstLoad: boolean): void {
    this.api.batches().subscribe({
      next: (rows) => {
        this.batchOptions = [
          { label: 'All batches', value: ALL },
          ...rows.map((b) => ({ label: b.is_active ? `${b.batch_no} (active)` : b.batch_no, value: b.batch_no })),
        ];
        const active = rows.find((b) => b.is_active);
        this.activeBatchNo = active?.batch_no ?? '';
        if (firstLoad) {
          // start on the running batch if it already has bottles, else everything
          this.selectedBatch = active && active.total > 0 ? active.batch_no : ALL;
          this.render();
        } else if (!this.batchOptions.some((o) => o.value === this.selectedBatch)) {
          this.selectedBatch = ALL;
        }
      },
      error: (err) => {
        this.errorMessage = apiErrorMessage(err, 'Could not load batches');
        if (firstLoad) this.render();
      },
    });
  }

  setActiveBatch(): void {
    const no = this.newBatchNo.trim().toUpperCase();
    if (!no || this.savingBatch) return;
    this.savingBatch = true;
    this.api.setActiveBatch(no).subscribe({
      next: (b) => {
        this.savingBatch = false;
        this.newBatchNo = '';
        this.activeBatchNo = b.batch_no ?? no;
        this.selectedBatch = this.activeBatchNo;
        this.loadBatches(false);
        this.render();
      },
      error: (err) => {
        this.savingBatch = false;
        this.errorMessage = apiErrorMessage(err, 'Could not set the batch');
      },
    });
  }

  // ── QC settings ───────────────────────────────────────────────────────
  private loadSettings(): void {
    this.api.qcSettings().subscribe({
      next: (s) => this.applySettings(s),
      error: () => {
        /* dashboard still works with the default threshold */
      },
    });
  }

  private applySettings(s: QcSettings): void {
    this.settings = s;
    this.threshold = Number(s.alert_fail_pct);
    this.rulesText = s.rules_text ?? '';
  }

  openSettings(): void {
    if (!this.settings) return;
    this.settingsDraft = { ...this.settings };
    this.showSettings = true;
  }

  saveSettings(): void {
    if (!this.settingsDraft || this.savingSettings) return;
    this.savingSettings = true;
    this.api.saveQcSettings({ ...this.settingsDraft, updated_by: 'dashboard' }).subscribe({
      next: (s) => {
        this.savingSettings = false;
        this.showSettings = false;
        this.applySettings(s);
        this.render();
      },
      error: (err) => {
        this.savingSettings = false;
        this.errorMessage = apiErrorMessage(err, 'Could not save QC settings');
      },
    });
  }

  // ── rendering ─────────────────────────────────────────────────────────
  private get batchParam(): string | null {
    return this.selectedBatch === ALL ? null : this.selectedBatch;
  }

  private render(silent = false): void {
    if (this.activeTabIndex === TAB_CAMERA) return;
    this.renderSub?.unsubscribe();
    if (!silent) this.loading = true;
    this.errorMessage = '';
    if (this.activeTabIndex === TAB_DAILY) this.renderDaily();
    else if (this.activeTabIndex === TAB_WEEKLY) this.renderWeekly();
    else if (this.activeTabIndex === TAB_MONTHLY) this.renderMonthly();
  }

  private done(): void {
    this.loading = false;
    this.lastUpdated = new Date();
  }

  private fail(err: unknown, what: string): void {
    this.loading = false;
    this.errorMessage = apiErrorMessage(err, what);
  }

  private renderDaily(): void {
    const day = this.iso(this.endDate ?? this.startDate ?? new Date());
    this.dailyDate = day;
    this.renderSub = forkJoin({
      daily: this.api.daily(this.batchParam, day),
      bottles: this.api.bottles(this.batchParam, day, day, this.failOnly),
    }).subscribe({
      next: ({ daily, bottles }) => {
        const h = daily.hours;
        this.dailyHourChartData = this.barData(
          h.map((x) => x.label),
          h.map((x) => x.pass),
          h.map((x) => x.fail),
        );
        this.dailyFillChartData = this.lineData(
          h.map((x) => x.label),
          [
            { label: 'Avg fill %', data: h.map((x) => x.avg_fill), borderColor: '#3b82f6', backgroundColor: '#3b82f6' },
            { label: 'Avg nata %', data: h.map((x) => x.avg_nata), borderColor: '#a855f7', backgroundColor: '#a855f7' },
          ],
        );
        this.dailyRows = bottles.items;
        this.dailyBottleCount = bottles.total_all;
        const isToday = day === this.iso(new Date());
        this.setKpis(daily.kpis.total, daily.kpis.pass,
          `${isToday ? 'Today' : 'Day'} · ${this.formatDate(day)}`,
          `${daily.alert_hours} of ${h.length} hours over limit`);
        this.done();
      },
      error: (err) => this.fail(err, 'Could not load the daily view'),
    });
  }

  private loadDailyTable(): void {
    const day = this.dailyDate || this.iso(new Date());
    this.api.bottles(this.batchParam, day, day, this.failOnly).subscribe({
      next: (b) => {
        this.dailyRows = b.items;
        this.dailyBottleCount = b.total_all;
      },
      error: (err) => this.fail(err, 'Could not load bottles'),
    });
  }

  private renderWeekly(): void {
    const [start, end] = this.range(7);
    this.renderSub = this.api.days(this.batchParam, start, end).subscribe({
      next: (days: DayRow[]) => {
        const w: WeeklyRow[] = days.map((d) => ({
          date: d.date, dow: d.dow, total: d.total, pass: d.pass, fail: d.fail,
          passPct: d.pass_pct, alert: d.alert,
        }));
        this.weeklyRows = w;
        this.weeklyMeta = `${this.formatDate(start)} – ${this.formatDate(end)}`;
        const labels = w.length > 7 ? w.map((d) => this.formatDate(d.date)) : w.map((d) => d.dow);
        this.weeklyBarChartData = this.barData(labels, w.map((d) => d.pass), w.map((d) => d.fail));
        this.weeklyPassChartData = this.lineData(labels, [
          { label: 'Pass %', data: w.map((d) => (d.total ? d.passPct : null)), borderColor: '#22c55e',
            backgroundColor: 'rgba(34,197,94,.12)', fill: true, spanGaps: true },
          this.limitLine(w.length),
        ]);
        const total = w.reduce((s, d) => s + d.total, 0);
        const pass = w.reduce((s, d) => s + d.pass, 0);
        this.setKpis(total, pass, `Week · ${this.weeklyMeta}`,
          `${w.filter((d) => d.alert).length} of ${w.length} days over limit`);
        this.done();
      },
      error: (err) => this.fail(err, 'Could not load the weekly view'),
    });
  }

  private renderMonthly(): void {
    const [start, end] = this.range(28);
    this.renderSub = this.api.weeks(this.batchParam, start, end).subscribe({
      next: (weeks: WeekRow[]) => {
        const m: MonthlyRow[] = weeks.map((x) => ({
          label: x.label,
          range: `${this.formatDate(x.range_start)} – ${this.formatDate(x.range_end)}`,
          rangeStart: x.range_start, rangeEnd: x.range_end,
          total: x.total, pass: x.pass, fail: x.fail, passPct: x.pass_pct, alerts: x.alert_days,
        }));
        this.monthlyRows = m;
        this.monthlyMeta = `${this.formatDate(start)} – ${this.formatDate(end)}`;
        this.monthlyBarChartData = this.barData(m.map((x) => x.label), m.map((x) => x.pass), m.map((x) => x.fail));
        this.monthlyPassChartData = this.lineData(m.map((x) => x.label), [
          { label: 'Pass %', data: m.map((x) => (x.total ? x.passPct : null)), borderColor: '#22c55e',
            backgroundColor: 'rgba(34,197,94,.12)', fill: true, spanGaps: true },
          this.limitLine(m.length),
        ]);
        const total = m.reduce((s, d) => s + d.total, 0);
        const pass = m.reduce((s, d) => s + d.pass, 0);
        const days = weeks.reduce((s, d) => s + d.days, 0);
        this.setKpis(total, pass, `${weeks.length} weeks · ${this.monthlyMeta}`,
          `${m.reduce((s, d) => s + d.alerts, 0)} alert days in ${days}`);
        this.done();
      },
      error: (err) => this.fail(err, 'Could not load the monthly view'),
    });
  }

  private setKpis(total: number, pass: number, scope: string, alertText: string): void {
    const fail = total - pass;
    const failPct = this.pct(fail, total);
    this.kpis = {
      total, pass, fail, passPct: this.pct(pass, total), failPct, scope, alertText,
      isAlert: failPct > this.threshold,
    };
  }

  /** [start, end] ISO dates for weekly/monthly (see the rules in the class comment). */
  private range(defaultDays: number): [string, string] {
    if (this.startDate && this.endDate) return [this.iso(this.startDate), this.iso(this.endDate)];
    if (this.startDate) {
      const end = new Date(this.startDate);
      end.setDate(end.getDate() + defaultDays - 1);
      return [this.iso(this.startDate), this.iso(end)];
    }
    const end = this.endDate ? new Date(this.endDate) : new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - (defaultDays - 1));
    return [this.iso(start), this.iso(end)];
  }

  // ── bottle detail ─────────────────────────────────────────────────────
  openBottle(row: BottleRow): void {
    this.showBottle = true;
    this.bottle = null;
    this.bottleError = '';
    this.bottleImageSize = { w: 0, h: 0 };
    this.bottleImageUrl = row.has_image ? this.api.bottleImageUrl(row.uuid) : '';
    this.api.bottle(row.uuid).subscribe({
      next: (b) => (this.bottle = b),
      error: (err) => (this.bottleError = apiErrorMessage(err, 'Could not load the bottle')),
    });
  }

  onBottleImageLoad(ev: Event): void {
    const img = ev.target as HTMLImageElement;
    this.bottleImageSize = { w: img.naturalWidth, h: img.naturalHeight };
  }

  onBottleImageError(): void {
    this.bottleImageUrl = '';
    this.bottleError = 'Evidence image not available (file moved, deleted, or outside HECTOR_EVIDENCE_ROOTS).';
  }

  // ── charts (unchanged look) ───────────────────────────────────────────
  private limitLine(n: number): any {
    return {
      label: `Alert limit (${100 - this.threshold}%)`,
      data: Array.from({ length: n }, () => 100 - this.threshold),
      borderColor: '#ef4444',
      borderDash: [6, 4],
      pointRadius: 0,
      borderWidth: 1.5,
    };
  }

  private barData(labels: string[], pass: number[], fail: number[]): any {
    return {
      labels,
      datasets: [
        { label: 'Pass', data: pass, backgroundColor: '#22c55e', borderRadius: 3 },
        { label: 'Fail', data: fail, backgroundColor: '#ef4444', borderRadius: 3 },
      ],
    };
  }

  private lineData(labels: string[], datasets: any[]): any {
    return { labels, datasets: datasets.map((d) => ({ tension: 0.3, pointRadius: 4, ...d })) };
  }

  private configureCharts(): void {
    const text = '#52616b',
      grid = '#e7ecef';
    this.barChartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: text, boxWidth: 12, boxHeight: 12 } } },
      scales: {
        x: { stacked: true, ticks: { color: text }, grid: { color: grid } },
        y: { stacked: true, beginAtZero: true, ticks: { color: text }, grid: { color: grid } },
      },
    };
    this.lineChartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: text, boxWidth: 12, boxHeight: 12 } } },
      scales: {
        x: { ticks: { color: text }, grid: { color: grid } },
        y: {
          beginAtZero: true, min: 0, max: 100,
          ticks: { color: text, callback: (v: any) => v + '%' },
          grid: { color: grid },
        },
      },
    };
  }

  // ── helpers ───────────────────────────────────────────────────────────
  trackBottle(_: number, b: BottleRow): string {
    return b.uuid;
  }

  pct(a: number, b: number): number {
    return b ? +((a / b) * 100).toFixed(1) : 0;
  }

  /** Local-time YYYY-MM-DD (toISOString would shift the day in IST). */
  iso(d: Date): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  formatDate(value: string): string {
    return new Date(value + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
}
