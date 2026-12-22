import {Injectable} from '@angular/core';
import { HttpClient } from "@angular/common/http";
import {defer, map, Observable, of, switchMap} from "rxjs";
import {GetFederatedInstancesResponse} from "../response/get-federated-instances.response";
import {GetFederatedInstancesV4Response} from "../response/federated-instances-v4.response";
import {LemmyLoginResponse} from "../response/lemmy-login-response";
import {GetSiteResponse} from "../response/get-site.response";
import {LemmySiteDetail} from "../response/lemmy-site-detail";
import {assertValidDomain} from "../shared/helper/domain";

@Injectable({
  providedIn: 'root'
})
export class LemmyApiService {
  constructor(
    private readonly httpClient: HttpClient,
  ) {
  }

  public getSiteInfo(instance: string): Observable<LemmySiteDetail> {
    return defer(() => {
      assertValidDomain(instance);

      return this.httpClient.get<LemmySiteDetail>(`https://${instance}/api/v3/site`);
    });
  }

  /** Lemmy 0.19: the whole blocked list in one response. */
  public getBlockedInstancesV3(instance: string): Observable<string[]> {
    return defer(() => {
      assertValidDomain(instance);

      return this.httpClient.get<GetFederatedInstancesResponse>(`https://${instance}/api/v3/federated_instances`).pipe(
        map (response => {
          return response.federated_instances?.blocked.map(instance => instance.domain) ?? [];
        }),
      );
    });
  }

  /**
   * Lemmy 1.0: /api/v3/federated_instances is gone, and /api/v4/federated_instances is
   * paginated with a cursor. The server caps limit at 50.
   */
  public getBlockedInstancesV4(instance: string): Observable<string[]> {
    return defer(() => {
      assertValidDomain(instance);

      const fetchPage = (cursor: string | null): Observable<string[]> => {
        const params: Record<string, string> = {kind: 'blocked', limit: '50'};
        if (cursor !== null) {
          params['page_cursor'] = cursor;
        }

        return this.httpClient.get<GetFederatedInstancesV4Response>(
          `https://${instance}/api/v4/federated_instances`,
          {params},
        ).pipe(
          switchMap(response => {
            const domains = (response.items ?? []).map(item => item.instance.domain);
            if (!response.next_page) {
              return of(domains);
            }

            return fetchPage(response.next_page).pipe(map (rest => [...domains, ...rest]));
          }),
        );
      };

      return fetchPage(null);
    });
  }

  public login(instance: string, username: string, password: string, totpToken: string | null = null): Observable<string> {
    return defer(() => {
      assertValidDomain(instance);

      const body: Record<string, string> = {
        username_or_email: username,
        password: password,
      };
      if (totpToken !== null) {
        body['totp_2fa_token'] = totpToken;
      }

      return this.httpClient.post<LemmyLoginResponse>(`https://${instance}/api/v3/user/login`, body).pipe(
        map (response => response.jwt),
      );
    });
  }

  public isCurrentUserAdmin(instance: string, jwt: string): Observable<boolean> {
    return defer(() => {
      assertValidDomain(instance);

      return this.httpClient.get<GetSiteResponse>(`https://${instance}/api/v3/site`, {
        headers: {
          authorization: `Bearer ${jwt}`,
        },
      }).pipe(
        map (response => {
          const currentUsername = response.my_user?.local_user_view?.person?.name;
          if (!currentUsername) {
            return false;
          }

          const admins = response.admins?.map(user => user.person.name) ?? [];

          return admins.includes(currentUsername);
        }),
      );
    });
  }

  /** Lemmy 0.19: replaces the whole blocklist in one PUT and returns 200 on success. */
  public updateBlocklistV3(instance: string, jwt: string, newInstancesToBlock: string[]): Observable<void> {
    return defer(() => {
      assertValidDomain(instance);

      return this.httpClient.put(`https://${instance}/api/v3/site`, {
        blocked_instances: newInstancesToBlock,
      }, {
        headers: {
          authorization: `Bearer ${jwt}`,
        },
      }).pipe(map(() => undefined));
    });
  }

  /**
   * Lemmy 1.0: EditSite dropped blocked_instances, so each domain is blocked or unblocked
   * on its own. The server refuses this call while an allowlist is configured.
   */
  public setInstanceBlockedV4(instance: string, jwt: string, domain: string, block: boolean): Observable<void> {
    return defer(() => {
      assertValidDomain(instance);
      assertValidDomain(domain);

      return this.httpClient.post(`https://${instance}/api/v4/admin/instance/block`, {
        instance: domain,
        block: block,
        reason: block
          ? 'Blocked by Fediseer synchronisation'
          : 'Unblocked by Fediseer synchronisation',
      }, {
        headers: {
          authorization: `Bearer ${jwt}`,
        },
      }).pipe(map(() => undefined));
    });
  }
}
