import { DestroyRef, InjectionToken, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';

import type { BrowserActivityOutcome, BrowserUsageEvent } from '@visomi-stack/web-shared-observability/lib/activity';
import type { BrowserErrorCode } from '@visomi-stack/web-shared-observability/lib/contract';
import type { createBrowserReporter } from '@visomi-stack/web-shared-observability/lib/browser';

// The browser entrypoint owns initialization; SSR never receives a reporter.
export const BROWSER_ERROR_REPORTER = new InjectionToken<ReturnType<typeof createBrowserReporter>>(
  'BrowserErrorReporter',
);

@Injectable()
export class BrowserTelemetry {
  private readonly reporter = inject(BROWSER_ERROR_REPORTER, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  private readonly cleanup = this.destroyRef.onDestroy(() => {
    this.reporter?.stop();
    this.reporter?.consent.stop();
  });

  observeNavigation(): void {
    const router = inject(Router);
    const reporter = this.reporter;

    if (!reporter) {
      return;
    }

    let previousPath: string | undefined;

    router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((navigation) => {
      if (!(navigation instanceof NavigationEnd)) {
        return;
      }

      const path = navigation.urlAfterRedirects.split(/[?#]/, 1)[0].replace(/\/$/, '');

      if (path === previousPath) {
        return;
      }

      previousPath = path;
      const event = navigationUsage(path);

      if (event) {
        void reporter.sendActivity({ kind: 'usage', event });
      }
    });
  }

  exampleTimer(): ((outcome: BrowserActivityOutcome) => void) | undefined {
    return this.reporter?.exampleTimer();
  }

  passwordSignInTimer(): ((outcome: BrowserActivityOutcome) => void) | undefined {
    return this.reporter?.passwordSignInTimer();
  }

  report(code: BrowserErrorCode, error?: unknown, correlation?: string): void {
    void this.reporter?.report(code, error, undefined, correlation);
  }
}

function navigationUsage(path: string): BrowserUsageEvent | undefined {
  if (path === '/admin/auth/sign-in') {
    return 'auth_opened';
  }

  if (path === '/admin/observability') {
    return 'observability_opened';
  }

  return /^\/admin\/(?:dashboard|visits|contacts\/[^/]+)$/.test(path) ? 'app_opened' : undefined;
}
