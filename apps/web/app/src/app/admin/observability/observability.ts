import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { afterNextRender, Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

import { telemetryFeatures, type TelemetryFeature } from '@visomi-stack/web-shared-observability/lib/features';
import {
  telemetryWindowHours,
  telemetryWindows,
  type ObservabilitySnapshot,
  type TelemetryFailure,
  type TelemetryGroup,
  type TelemetrySelection,
} from '@visomi-stack/web-shared-observability/lib/jaeger-traces';
import { loader } from '@visomi-stack/web-frontend-ui/lib/feedback';
import { input as control } from '@visomi-stack/web-frontend-ui/lib/forms';

import { BrowserTelemetry } from '../../shared/observability/browser-telemetry';
import { Button } from '../../ui/actions/button';
import { Alert } from '../../ui/feedback/alert';
import { Label } from '../../ui/forms/label';
import { Card } from '../../ui/layout/card';
import { Code } from '../../ui/typography/code';
import { Heading } from '../../ui/typography/heading';
import { Text } from '../../ui/typography/text';
import { Session } from '../auth/session';

import { ActivityTable } from './activity-table/activity-table';
import { BrowserErrorPanel } from './browser-error-panel/browser-error-panel';
import { FeatureCharts } from './feature-charts/feature-charts';

const snapshotPath = '/api/admin/observability';

function byFeature(groups: readonly TelemetryGroup[]) {
  const features = new Map<TelemetryFeature, TelemetryGroup[]>();

  for (const group of groups) {
    const entry = features.get(group.feature) ?? [];

    entry.push(group);
    features.set(group.feature, entry);
  }

  return [...features.entries()];
}

@Component({
  selector: 'app-observability',
  imports: [
    Alert,
    Button,
    Card,
    Code,
    Heading,
    Label,
    Text,
    DatePipe,
    DecimalPipe,
    FeatureCharts,
    ActivityTable,
    BrowserErrorPanel,
  ],
  templateUrl: './observability.html',
  styleUrl: './observability.css',
})
export class Observability {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(Session);
  private readonly telemetry = inject(BrowserTelemetry, { optional: true });

  private readonly rendered = signal(false);
  protected readonly selection = signal<TelemetrySelection>({ window: '24h' });
  protected readonly operations = signal<string[]>([]);
  protected readonly example = signal<'idle' | 'running' | 'done' | 'error'>('idle');

  protected readonly active = computed(() => this.rendered() && this.session.valid());

  private readonly snapshotResource = httpResource<ObservabilitySnapshot>(() => {
    if (!this.active()) {
      return undefined;
    }

    const { window, feature, operation } = this.selection();

    return {
      url: snapshotPath,
      transferCache: false,
      redirect: 'error',
      params: { window, ...(feature && { feature }), ...(operation && { operation }) },
    };
  });

  protected readonly snapshot = computed<ObservabilitySnapshot | undefined>(() => {
    if (!this.active() || this.snapshotResource.isLoading()) {
      return undefined;
    }

    return this.snapshotResource.error() ? { state: 'query_error' } : this.snapshotResource.value();
  });
  protected readonly backendByFeature = computed(() => {
    const result = this.snapshot();

    return result?.state === 'ready' ? byFeature(result.backend.groups) : [];
  });
  protected readonly usageByFeature = computed(() => {
    const result = this.snapshot();

    return result?.state === 'ready' ? byFeature(result.usage.groups) : [];
  });

  protected readonly loaderClasses = loader.classes();
  protected readonly selectClasses = control.classes({ size: 'sm' });
  protected readonly features = telemetryFeatures;
  protected readonly windows = telemetryWindows;
  protected readonly windowHours = telemetryWindowHours;
  protected readonly featureLabels = {
    api: $localize`:@@observabilityFeatureApi:API`,
    app: $localize`:@@observabilityFeatureApp:Application`,
    auth: $localize`:@@observabilityFeatureAuth:Authentication`,
    blog: $localize`:@@observabilityFeatureBlog:Blog`,
    contact: $localize`:@@observabilityFeatureContact:Contact`,
    observability: $localize`:@@observabilityFeatureObservability:Observability`,
    realtime: $localize`:@@observabilityFeatureRealtime:Realtime`,
    site: $localize`:@@observabilityFeatureSite:Website`,
    social_images: $localize`:@@observabilityFeatureSocialImages:Social images`,
  } satisfies Record<TelemetryFeature, string>;
  protected readonly failureLabels = {
    error: $localize`:@@observabilityFailed:Error`,
    cancelled: $localize`:@@observabilityErrorCancelled:Cancelled`,
    unavailable: $localize`:@@observabilityErrorUnavailable:Unavailable`,
    internal: $localize`:@@observabilityErrorInternal:Internal error`,
    invalid_request: $localize`:@@observabilityErrorInvalidRequest:Invalid request`,
    unauthenticated: $localize`:@@observabilityErrorUnauthenticated:Unauthenticated`,
    forbidden: $localize`:@@observabilityErrorForbidden:Forbidden`,
    not_found: $localize`:@@observabilityErrorNotFound:Not found`,
    conflict: $localize`:@@observabilityErrorConflict:Conflict`,
    rate_limited: $localize`:@@observabilityErrorRateLimited:Rate limited`,
    rejected: $localize`:@@observabilityRejected:Rejected`,
  } satisfies Record<TelemetryFailure['category'], string>;

  protected changeWindow(value: string): void {
    const window = this.windows.find((candidate) => candidate === value);

    if (window && window !== this.selection().window) {
      this.selection.update((selection) => ({ ...selection, window }));
    }
  }

  protected changeFeature(value: string): void {
    const feature = this.features.find((candidate) => candidate === value);

    this.operations.set([]);
    this.selection.update(({ window }) => ({ window, feature }));
  }

  protected changeOperation(value: string): void {
    this.selection.update((selection) => ({ ...selection, operation: value || undefined }));
  }

  protected refresh(): void {
    this.snapshotResource.reload();
  }

  protected async runExample(): Promise<void> {
    if (!this.active() || this.example() === 'running') {
      return;
    }

    const stop = this.telemetry?.exampleTimer();

    this.example.set('running');

    try {
      const result = await firstValueFrom(
        this.http
          .get<void>(snapshotPath + '/example', {
            transferCache: false,
            redirect: 'error',
            observe: 'response',
          })
          .pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: undefined },
      );

      stop?.(result ? 'success' : 'cancelled');
      this.example.set(result ? 'done' : 'idle');
    } catch {
      stop?.('error');
      this.example.set('error');
    }
  }

  protected readonly updateOperationsEffect = effect(() => {
    const result = this.snapshot();

    if (result?.state === 'ready') {
      const selected = this.selection().operation;
      const available = result.backend.operations;

      if (selected) {
        // A filtered search only discovers the selected operation. Keep the feature's other options usable.
        this.operations.update((previous) => [...new Set([...previous, ...available, selected])].sort());
      } else {
        this.operations.set(available);
      }
    }
  });

  private readonly enableSnapshot = afterNextRender(() => this.rendered.set(true));
}
