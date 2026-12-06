import {Injectable} from '@angular/core';
import {defer, EMPTY, expand, Observable, reduce} from "rxjs";
import { HttpClient } from "@angular/common/http";
import {AccessTokenResponse} from "../response/access-token.response";
import {MastodonBlocklistItem, MastodonBlocklistResponse} from "../response/mastodon-blocklist.response";
import {MastodonDomainBlocklistRequest} from "../types/mastodon-domain-blocklist-request";
import {MastodonLinkParserService} from "./mastodon-link-parser.service";
import {assertValidDomain} from "../shared/helper/domain";

export interface GetTokenOptions {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scope: string[];
  codeVerifier?: string;
}

@Injectable({
  providedIn: 'root'
})
export class MastodonApiService {
  constructor(
    private readonly httpClient: HttpClient,
    private readonly mastodonLinkParser: MastodonLinkParserService,
  ) {
  }

  public getToken(instance: string, options: GetTokenOptions): Observable<AccessTokenResponse> {
    return defer(() => {
      assertValidDomain(instance);

      const formData = new FormData();
      formData.set('grant_type', 'authorization_code');
      formData.set('code', options.code);
      formData.set('client_id', options.clientId);
      formData.set('client_secret', options.clientSecret);
      formData.set('redirect_uri', options.redirectUri);
      formData.set('scope', options.scope.join(' '));
      if (options.codeVerifier) {
        formData.set('code_verifier', options.codeVerifier);
      }

      return this.httpClient.post<AccessTokenResponse>(`https://${instance}/oauth/token`, formData);
    });
  }

  public getBlocklist(instance: string, token: string): Observable<MastodonBlocklistResponse> {
    return defer(() => {
      assertValidDomain(instance);

      const origin = new URL(`https://${instance}`).origin;
      const request = (url: string) => this.httpClient.get<MastodonBlocklistResponse>(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        observe: 'response'
      });

      return request(`${origin}/api/v1/admin/domain_blocks`).pipe(
        expand(response => {
          const header = response.headers.get('Link');
          if (!header) {
            return EMPTY;
          }

          const links = this.mastodonLinkParser.getLinks(header);
          if (!links.next) {
            return EMPTY;
          }

          let nextUrl: URL;
          try {
            nextUrl = new URL(links.next);
          } catch {
            return EMPTY;
          }

          // Never send the bearer token to a different origin.
          if (nextUrl.origin !== origin) {
            return EMPTY;
          }

          return request(nextUrl.toString());
        }),
        reduce((acc, value) => acc.concat(value.body!), ([] as MastodonBlocklistResponse)),
      );
    });
  }

  public addInstanceToBlocklist(
    instance: string,
    token: string,
    instanceToBlocklist: string,
    options: MastodonDomainBlocklistRequest = {}
  ): Observable<MastodonBlocklistItem> {
    return defer(() => {
      assertValidDomain(instance);

      return this.httpClient.post<MastodonBlocklistItem>(`https://${instance}/api/v1/admin/domain_blocks`, {...options, domain: instanceToBlocklist}, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
    });
  }

  public deleteFromBlocklist(instance: string, token: string, instanceId: string): Observable<object> {
    return defer(() => {
      assertValidDomain(instance);

      return this.httpClient.delete<object>(`https://${instance}/api/v1/admin/domain_blocks/${instanceId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
    });
  }
}
