import {CanActivateFn, Router} from "@angular/router";
import {AuthenticationManagerService} from "../services/authentication-manager.service";
import {CachedFediseerApiService} from "../services/cached-fediseer-api.service";
import {MessageService} from "../services/message.service";
import {inject} from "@angular/core";
import {catchError, map, of, switchMap} from "rxjs";
import {canSynchronizeBlocklist} from "../shared/helper/software";

export class Guards {
  public static isLoggedIn(): CanActivateFn {
    return () => {
      const auth: AuthenticationManagerService = inject(AuthenticationManagerService);
      const router: Router = inject(Router);

      return auth.currentInstance.pipe(
        map (instance => {
          if (!instance.anonymous) {
            return true;
          }

          return router.createUrlTree(['/auth/login']);
        }),
      );
    };
  }

  public static isNotLoggedIn(): CanActivateFn {
    return () => {
      const auth: AuthenticationManagerService = inject(AuthenticationManagerService);
      const router: Router = inject(Router);

      return auth.currentInstance.pipe(
        map (instance => {
          if (instance.anonymous) {
            return true;
          }

          return router.createUrlTree(['/']);
        }),
      );
    };
  }

  /**
   * PyLova and PieFed only serve read-only /api/v3 routes, so the synchronize page needs
   * Lemmy. A direct link from a PyLova or PieFed instance gets an explanation, not a 404.
   */
  public static canSynchronizeLemmy(): CanActivateFn {
    return () => {
      const auth: AuthenticationManagerService = inject(AuthenticationManagerService);
      const cachedApi: CachedFediseerApiService = inject(CachedFediseerApiService);
      const messageService: MessageService = inject(MessageService);
      const router: Router = inject(Router);

      return auth.currentInstance.pipe(
        switchMap(instance => {
          if (instance.anonymous) {
            return of(router.createUrlTree(['/auth/login']));
          }

          return cachedApi.getCurrentInstanceInfo().pipe(
            map (response => {
              const software = response.success ? response.successResponse!.software : null;
              if (canSynchronizeBlocklist(software)) {
                return true;
              }

              messageService.createError('Blocklist synchronization is only available for Lemmy.');
              return router.createUrlTree(['/']);
            }),
            catchError(() => of(router.createUrlTree(['/']))),
          );
        }),
      );
    };
  }
}
