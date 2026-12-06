import {Injectable} from '@angular/core';
import { HttpClient } from "@angular/common/http";
import {defer, map, Observable} from "rxjs";
import {GetFederatedInstancesResponse} from "../response/get-federated-instances.response";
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

  public getBlockedInstances(instance: string): Observable<string[]> {
    return defer(() => {
      assertValidDomain(instance);

      return this.httpClient.get<GetFederatedInstancesResponse>(`https://${instance}/api/v3/federated_instances`).pipe(
        map (response => {
          return response.federated_instances?.blocked.map(instance => instance.domain) ?? [];
        }),
      );
    });
  }

  public login(instance: string, username: string, password: string, totpToken: string | null = null): Observable<string> {
    return defer(() => {
      assertValidDomain(instance);

      const body: {[key: string]: string} = {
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

  public updateBlocklist(instance: string, jwt: string, newInstancesToBlock: string[]): Observable<void> {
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
}
