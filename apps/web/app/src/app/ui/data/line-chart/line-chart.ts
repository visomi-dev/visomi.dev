import { Component, computed, input } from '@angular/core';

import { lineChart } from '@visomi-stack/web-frontend-ui/lib/line-chart';

import { Card } from '../../layout/card';
import { Text } from '../../typography/text';

@Component({
  selector: 'app-line-chart',
  imports: [Card, Text],
  host: { class: /* tw */ 'block min-w-0' },
  styleUrl: './line-chart.css',
  templateUrl: './line-chart.html',
})
export class LineChart {
  readonly values = input.required<readonly (number | null)[]>();
  readonly comparison = input<readonly (number | null)[]>([]);
  readonly scale = input<{ max: number; label: string | null }>();
  readonly labelledBy = input.required<string>();
  readonly describedBy = input<string | null>(null);
  readonly startLabel = input<string | null>(null);
  readonly endLabel = input<string | null>(null);

  protected readonly series = computed(() => {
    const values = [this.values(), this.comparison()];
    const domain = [...values.flat(), this.scale()?.max ?? null];

    return values
      .filter((line) => line.length)
      .map((line, index) => {
        const points = lineChart.points(line, domain);
        let segment: string[] = [];
        const segments = [segment];

        for (const point of points) {
          if (point) {
            segment.push(`${point.x},${point.y}`);
          } else if (segment.length) {
            segment = [];
            segments.push(segment);
          }
        }

        return {
          points,
          segments: segments.filter((entries) => entries.length).map((entries) => entries.join(' ')),
          dashed: index > 0,
        };
      });
  });

  protected readonly styles = lineChart;
}
