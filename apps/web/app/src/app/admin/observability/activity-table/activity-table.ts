import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, input } from '@angular/core';

import type { TelemetryFeature } from '@visomi-stack/web-shared-observability/lib/features';
import type { TelemetryGroup, TelemetryKind } from '@visomi-stack/web-shared-observability/lib/jaeger-traces';

import { Table } from '../../../ui/data/table';
import { Code } from '../../../ui/typography/code';
import { Text } from '../../../ui/typography/text';

@Component({
  selector: 'app-observability-activity-table',
  imports: [Code, DecimalPipe, PercentPipe, Table, Text],
  styleUrl: './activity-table.css',
  templateUrl: './activity-table.html',
})
export class ActivityTable {
  readonly groups = input.required<readonly TelemetryGroup[]>();
  readonly heading = input.required<string>();
  readonly showNotFound = input(false);

  readonly labels = input.required<Readonly<Record<TelemetryFeature, string>>>();

  protected readonly kindLabels = {
    operation: $localize`:@@observabilityOperation:Operation`,
    event: $localize`:@@observabilityEvent:Product event`,
    flow: $localize`:@@observabilityFlow:Browser flow`,
  } satisfies Record<TelemetryKind, string>;
}
