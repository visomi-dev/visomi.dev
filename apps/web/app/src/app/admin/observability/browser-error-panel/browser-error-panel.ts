import { DatePipe } from '@angular/common';
import { Component, inject, input, LOCALE_ID } from '@angular/core';

import type { BrowserErrorRow } from '@visomi-stack/web-shared-observability/lib/jaeger-traces';
import { browserPrivacyCopy } from '@visomi-stack/web-shared-observability/lib/privacy-copy';

import { Card } from '../../../ui/layout/card';
import { Disclosure } from '../../../ui/overlays/disclosure';
import { Code } from '../../../ui/typography/code';
import { Heading } from '../../../ui/typography/heading';
import { Text } from '../../../ui/typography/text';

@Component({
  selector: 'app-browser-error-panel',
  imports: [Card, Code, DatePipe, Disclosure, Heading, Text],
  templateUrl: './browser-error-panel.html',
  styleUrl: './browser-error-panel.css',
})
export class BrowserErrorPanel {
  readonly reports = input.required<readonly BrowserErrorRow[]>();

  protected readonly copy = browserPrivacyCopy[inject(LOCALE_ID).startsWith('es') ? 'es' : 'en'];
  protected readonly codeLabels = {
    request_failed: $localize`:@@observabilityBrowserErrorRequest:Request failed`,
    unhandled_exception: this.copy.exception,
    unhandled_rejection: this.copy.rejection,
    startup_failed: this.copy.startup,
  };
}
