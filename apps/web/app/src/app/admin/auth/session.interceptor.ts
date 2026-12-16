import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, takeUntil, throwError } from 'rxjs';

import { Session } from './session';

export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!/^\/api\/(?:contact\/submissions(?:\/|$)|admin\/observability(?:\/example)?$)/.test(request.url)) {
    return next(request);
  }

  const session = inject(Session);

  return next(request).pipe(
    takeUntil(session.cancelled),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        session.invalidate();
        void session.revalidate();
      }

      return throwError(() => error);
    }),
  );
};
