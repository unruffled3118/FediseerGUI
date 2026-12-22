import {Injectable} from '@angular/core';
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import {InstanceDetailResponse} from "../response/instance-detail.response";
import {environment} from "../../environments/environment";
import {catchError, forkJoin, map, Observable, of, switchMap, timeout, TimeoutError} from "rxjs";
import {AuthenticationManagerService} from "./authentication-manager.service";
import {ErrorResponse} from "../response/error.response";
import {InstanceListResponse} from "../response/instance-list.response";
import {SuccessResponse} from "../response/success.response";
import {SuspiciousInstanceDetailResponse} from "../response/suspicious-instance-detail.response";
import {NormalizedInstanceDetailResponse} from "../response/normalized-instance-detail.response";
import {EditableInstanceData} from "../types/editable-instance-data";
import {ChangedResponse} from "../response/changed.response";
import {ActionLogResponse} from "../response/action-log.response";
import {ResetApiKeyResponse} from "../response/reset-api-key.response";
import {PrivateMessageProxy} from "../types/private-message-proxy";
import {SolicitationInstanceDetailResponse} from "../response/solicitation-instance-detail.response";
import {ActionLogFilter} from "../types/action-log.filter";
import {int} from "../types/number";
import {SafelistFilter} from "../types/safelist-filter";
import {FediseerConfigResponse} from "../response/fediseer-config.response";
import {FaqEntryResponse} from "../response/faq-entry.response";
import {SafelistedDomainsResponse} from "../response/safelisted-domains.response";

export interface ApiResponse<T> {
  success: boolean;
  successResponse?: T;
  errorResponse?: ErrorResponse;
  statusCode: int;
}

enum HttpMethod {
  Get = 'GET',
  Put = 'PUT',
  Delete = 'DELETE',
  Patch = 'PATCH',
  Post = 'POST',
}

@Injectable({
  providedIn: 'root'
})
export class FediseerApiService {
  public readonly defaultPerPage: int = 30;
  public readonly maxPerPage: int = 100; // from api
  /** How many safelisted domains the reason autocomplete samples. */
  private readonly censuredDomainSample = 300;
  /** A hung connection would otherwise keep a page loading for as long as the tab is open. */
  private readonly requestTimeout = 30_000;

  constructor(
    private readonly httpClient: HttpClient,
    private readonly authManager: AuthenticationManagerService,
  ) {
  }

  public get endorsementsBadgeUrl(): string {
    return this.createUrl(`badges/endorsements/${this.authManager.currentInstanceSnapshot.name}.svg`);
  }

  public get guaranteesBadgeUrl(): string {
    return this.createUrl(`badges/guarantees/${this.authManager.currentInstanceSnapshot.name}.svg`);
  }

  /**
   * The badge endpoints answer with an svg and no cache headers, so a plain img tag makes
   * the browser revalidate both images on every reload. Reading them once and holding them
   * as a data url keeps that down to one fetch per cache window.
   */
  public getBadgeImage(url: string): Observable<string> {
    return this.httpClient.get(url, {responseType: 'text'}).pipe(
      map (svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`),
    );
  }

  public getCurrentInstanceInfo(apiKey: string | null = null): Observable<ApiResponse<InstanceDetailResponse>> {
    const headers: {apikey?: string} = {};
    if (apiKey !== null) {
      headers.apikey = apiKey;
    }
    return this.sendRequest(HttpMethod.Get, 'find_instance', null, headers);
  }

  public getInstanceInfo(instance: string): Observable<ApiResponse<InstanceDetailResponse>> {
    return this.sendRequest(HttpMethod.Get, `whitelist/${instance}`);
  }

  public claimInstance(instance: string, admin: string, proxy: PrivateMessageProxy): Observable<ApiResponse<InstanceDetailResponse>> {
    return this.sendRequest(HttpMethod.Put, `whitelist/${instance}`, {
      admin: admin,
      pm_proxy: proxy,
    });
  }

  public getEndorsementsForInstance(instance: string): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    return this.sendRequest(HttpMethod.Get, `endorsements/${instance}`);
  }

  public getEndorsementsByInstances(instances: string[]): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    const instanceString = instances.join(',');
    return this.sendRequest(HttpMethod.Get, `approvals/${instanceString}`);
  }

  public endorseInstance(instance: string, reason: string | null = null): Observable<ApiResponse<SuccessResponse>> {
    const body: {reason?: string} = {};
    if (reason) {
      body.reason = reason;
    }
    return this.sendRequest(HttpMethod.Put, `endorsements/${instance}`, body);
  }

  public updateEndorsement(instance: string, reason: string | null): Observable<ApiResponse<SuccessResponse>> {
    const body: Record<string, string> = {};
    if (reason) {
      body['reason'] = reason;
    }
    return this.sendRequest(HttpMethod.Patch, `endorsements/${instance}`, body);
  }

  public cancelEndorsement(instance: string): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Delete, `endorsements/${instance}`);
  }

  public getGuaranteesByInstance(instance: string): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    return this.sendRequest(HttpMethod.Get, `guarantors/${instance}`);
  }

  public guaranteeInstance(instance: string): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Put, `guarantees/${instance}`);
  }

  public cancelGuarantee(instance: string): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Delete, `guarantees/${instance}`);
  }

  public getCensuresByInstances(instances: string[], page: int = 1, limit: int = this.defaultPerPage): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    const body: Record<string, string> = {
      page: String(page),
      limit: String(limit),
    };
    return this.sendRequest(
      HttpMethod.Get,
      `censures_given/${instances.join(',')}`,
      body,
    );
  }

  public getAllCensuresByInstances(instances: string[]): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    return this.fetchAllPages(page => this.getCensuresByInstances(instances, page, this.maxPerPage), this.maxPerPage);
  }

  /**
   * Names only, for suggestion lists. Same endpoint as getAllCensuresByInstances,
   * but the api answers with about 6 kB of domains instead of pages of full
   * instance records, so one request replaces a page-through of fifteen.
   */
  public getCensuredDomainsByInstances(instances: string[]): Observable<ApiResponse<SafelistedDomainsResponse>> {
    return this.sendRequest(
      HttpMethod.Get,
      `censures_given/${instances.join(',')}`,
      {domains: 'true'},
    );
  }

  public getCensuresForInstance(instance: string): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    return this.sendRequest(HttpMethod.Get, `censures/${instance}`);
  }

  public cancelCensure(instance: string): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Delete, `censures/${instance}`);
  }

  public censureInstance(instance: string, reason: string | null, evidence: string | null = null): Observable<ApiResponse<SuccessResponse>> {
    const body: Record<string, string> = {};
    if (reason) {
      body['reason'] = reason;
    }
    if (evidence) {
      body['evidence'] = evidence;
    }
    return this.sendRequest(HttpMethod.Put, `censures/${instance}`, body);
  }

  public updateCensure(instance: string, reason: string | null, evidence: string | null): Observable<ApiResponse<SuccessResponse>> {
    const body: Record<string, string> = {};
    if (reason) {
      body['reason'] = reason;
    }
    body['evidence'] = evidence ?? '';
    return this.sendRequest(HttpMethod.Patch, `censures/${instance}`, body);
  }

  public getHesitationsByInstances(instances: string[], page: int = 1, limit: int = this.defaultPerPage): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    const body: Record<string, string> = {
      page: String(page),
      limit: String(limit),
    };
    return this.sendRequest(
      HttpMethod.Get,
      `hesitations_given/${instances.join(',')}`,
      body,
    );
  }

  public getAllHesitationsByInstances(instances: string[]): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    return this.fetchAllPages(page => this.getHesitationsByInstances(instances, page, this.maxPerPage), this.maxPerPage);
  }

  /** Names only, for list membership checks. See getCensuredDomainsByInstances. */
  public getHesitatedDomainsByInstances(instances: string[]): Observable<ApiResponse<SafelistedDomainsResponse>> {
    return this.sendRequest(
      HttpMethod.Get,
      `hesitations_given/${instances.join(',')}`,
      {domains: 'true'},
    );
  }

  public getHesitationsForInstance(instance: string): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    return this.sendRequest(HttpMethod.Get, `hesitations/${instance}`);
  }

  public hesitateOnAnInstance(instance: string, reason: string | null, evidence: string | null = null): Observable<ApiResponse<SuccessResponse>> {
    const body: Record<string, string> = {};
    if (reason) {
      body['reason'] = reason;
    }
    if (evidence) {
      body['evidence'] = evidence;
    }
    return this.sendRequest(HttpMethod.Put, `hesitations/${instance}`, body);
  }

  public cancelHesitation(instance: string): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Delete, `hesitations/${instance}`);
  }

  public updateHesitation(instance: string, reason: string | null, evidence: string | null): Observable<ApiResponse<SuccessResponse>> {
    const body: Record<string, string> = {};
    if (reason) {
      body['reason'] = reason;
    }
    body['evidence'] = evidence ?? '';
    return this.sendRequest(HttpMethod.Patch, `hesitations/${instance}`, body);
  }

  public getSafelistedInstances(filter: SafelistFilter = {}, page: int = 1, limit: int = this.defaultPerPage): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    return this.sendRequest(
      HttpMethod.Get,
      `whitelist`,
      {
        page: String(page),
        limit: String(limit),
        ...this.getSafelistFilterParams(filter),
      },
    );
  }

  public getSafelistedDomains(filter: SafelistFilter = {}, page: int = 1): Observable<ApiResponse<SafelistedDomainsResponse>> {
    return this.sendRequest(
      HttpMethod.Get,
      `whitelist`,
      {
        page: String(page),
        limit: String(this.maxPerPage),
        domains: 'true',
        ...this.getSafelistFilterParams(filter),
      },
    );
  }

  public getAllSafelistedDomains(filter: SafelistFilter = {}): Observable<ApiResponse<SafelistedDomainsResponse>> {
    return this.fetchAllDomainPages(page => this.getSafelistedDomains(filter, page));
  }

  public getAllSafelistedInstances(filter: SafelistFilter = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    return this.fetchAllPages(page => this.getSafelistedInstances(filter, page, this.maxPerPage), this.maxPerPage);
  }

  private fetchAllPages<T>(
    fetchPage: (page: int) => Observable<ApiResponse<InstanceListResponse<T>>>,
    pageSize: int,
  ): Observable<ApiResponse<InstanceListResponse<T>>> {
    return fetchPage(1).pipe(
      switchMap(first => {
        if (!first.success) {
          return of(first);
        }

        const firstPage = first.successResponse!;
        const total = firstPage.total ?? 0;
        if (firstPage.instances.length < pageSize) {
          return of(first);
        }

        const pageCount = Math.min(Math.max(1, Math.ceil(total / pageSize)), 100);
        if (pageCount <= 1) {
          return of(first);
        }

        const pages = Array.from({length: pageCount - 1}, (_, index) => index + 2);

        return forkJoin(pages.map(page => fetchPage(page))).pipe(
          map (responses => {
            const instances = [...firstPage.instances];
            for (const response of responses) {
              if (!response.success) {
                return response;
              }
              instances.push(...response.successResponse!.instances);
            }

            return {
              success: true,
              successResponse: {instances, total},
              statusCode: first.statusCode,
            };
          }),
        );
      }),
    );
  }

  private fetchAllDomainPages(
    fetchPage: (page: int) => Observable<ApiResponse<SafelistedDomainsResponse>>,
  ): Observable<ApiResponse<SafelistedDomainsResponse>> {
    return fetchPage(1).pipe(
      switchMap(first => {
        if (!first.success) {
          return of(first);
        }

        const firstPage = first.successResponse!;
        const total = firstPage.total ?? 0;
        if (firstPage.domains.length < this.maxPerPage) {
          return of(first);
        }

        const pageCount = Math.min(Math.max(1, Math.ceil(total / this.maxPerPage)), 100);
        if (pageCount <= 1) {
          return of(first);
        }

        const pages = Array.from({length: pageCount - 1}, (_, index) => index + 2);

        return forkJoin(pages.map(page => fetchPage(page))).pipe(
          map (responses => {
            const domains = [...firstPage.domains];
            for (const response of responses) {
              if (!response.success) {
                return response;
              }
              domains.push(...response.successResponse!.domains);
            }

            return {
              success: true,
              successResponse: {domains, total},
              statusCode: first.statusCode,
            };
          }),
        );
      }),
    );
  }

  private getSafelistFilterParams(filter: SafelistFilter): Record<string, string> {
    const body: Record<string, string> = {};
    if (filter.tags !== undefined) {
      body['tags_csv'] = filter.tags.join(',');
    }
    if (filter.minimumEndorsements !== undefined) {
      body['endorsements'] = String(filter.minimumEndorsements);
    }
    if (filter.minimumGuarantors !== undefined) {
      body['guarantors'] = String(filter.minimumGuarantors);
    }

    return body;
  }

  public getSuspiciousInstances(): Observable<ApiResponse<InstanceListResponse<SuspiciousInstanceDetailResponse>>> {
    return this.sendRequest(HttpMethod.Get, `instances`);
  }

  public getCensuredInstances(safelistedDomains: string[] | null = null): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    if (safelistedDomains !== null) {
      return this.getCensuresForDomainSample(safelistedDomains);
    }

    return this.getAllSafelistedDomains().pipe(
      switchMap(response => {
        if (!response.success) {
          return of<ApiResponse<InstanceListResponse<InstanceDetailResponse>>>({
            success: false,
            errorResponse: response.errorResponse,
            statusCode: response.statusCode,
          });
        }

        return this.getCensuresForDomainSample(response.successResponse!.domains);
      }),
    );
  }

  /**
   * Reasons autocomplete needs a sample of censures, not the full records of every
   * censured instance. Sampling the first 300 domains and taking page one of each
   * chunk gives the same handful of reason strings for a fixed number of requests
   * instead of paging through every result.
   */
  private getCensuresForDomainSample(safelistedDomains: string[]): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    const domains = safelistedDomains.slice(0, this.censuredDomainSample);
    if (domains.length === 0) {
      return of<ApiResponse<InstanceListResponse<InstanceDetailResponse>>>({
        success: true,
        successResponse: {instances: [], total: 0},
        statusCode: 200,
      });
    }

    const chunks: string[][] = [];
    for (let index = 0; index < domains.length; index += this.maxPerPage) {
      chunks.push(domains.slice(index, index + this.maxPerPage));
    }

    return forkJoin(chunks.map(chunk => this.getCensuresByInstances(chunk, 1, this.maxPerPage))).pipe(
      map ((responses): ApiResponse<InstanceListResponse<InstanceDetailResponse>> => {
        const instances: InstanceDetailResponse[] = [];
        let failure: ApiResponse<InstanceListResponse<InstanceDetailResponse>> | null = null;
        for (const current of responses) {
          if (!current.success) {
            failure = current;
            continue;
          }
          instances.push(...current.successResponse!.instances);
        }

        if (failure !== null) {
          return {
            success: false,
            errorResponse: failure.errorResponse,
            statusCode: failure.statusCode,
          };
        }

        return {
          success: true,
          successResponse: {instances, total: instances.length},
          statusCode: 200,
        };
      }),
    );
  }

  public getUsedReasons(instances: string[] = [], safelistedDomains: string[] | null = null): Observable<string[] | null> {
    const result = instances.length > 0
      ? this.getAllCensuresByInstances(instances)
      : this.getCensuredInstances(safelistedDomains);

    return result.pipe(
      map (response => {
        if (!response.success) {
          return null;
        }

        const reasons = new Set<string>();
        for (const instance of response.successResponse!.instances) {
          const normalized = NormalizedInstanceDetailResponse.fromInstanceDetail(instance);
          for (const reason of normalized.unmergedCensureReasons) {
            reasons.add(reason);
          }
        }

        return [...reasons];
      }),
    );
  }

  public getUsedEndorsementReasons(): Observable<string[] | null> {
    return this.getEndorsementsByInstances([this.authManager.currentInstanceSnapshot.name]).pipe(
      map (response => {
        if (!response.success) {
          return null;
        }

        const reasons = new Set<string>();
        for (const instance of response.successResponse!.instances) {
          const normalized = NormalizedInstanceDetailResponse.fromInstanceDetail(instance);
          for (const reason of normalized.unmergedEndorsementReasons) {
            reasons.add(reason);
          }
        }

        return [...reasons];
      }),
    );
  }

  public updateInstanceData(instance: string, data: EditableInstanceData): Observable<ApiResponse<ChangedResponse>> {
    const body = {...data};
    if (body.sysadmins === null) {
      delete body.sysadmins;
    }
    if (body.moderators === null) {
      delete body.moderators;
    }
    return this.sendRequest(HttpMethod.Patch, `whitelist/${instance}`, body);
  }

  public getActionLog(
    pageStart: int = 1,
    pageEnd: int = 1,
    filter: ActionLogFilter = {},
    limit: int | null = null,
  ): Observable<ActionLogResponse|null> {
    const body: Record<string, string> = {};
    if (filter.activity !== undefined) {
      body['report_activity'] = filter.activity;
    }
    if (filter.type !== undefined) {
      body['report_type'] = filter.type;
    }
    if (filter.sourceDomains?.length) {
      body['source_domains_csv'] = filter.sourceDomains.join(',');
    }
    if (filter.targetDomains?.length) {
      body['target_domains_csv'] = filter.targetDomains.join(',');
    }

    if (limit !== null) {
      body['limit'] = String(limit);
    }

    const requests: Observable<ApiResponse<ActionLogResponse>>[] = [];
    for (let i = pageStart; i <= pageEnd; ++i) {
      const localBody = {...body};
      localBody['page'] = String(i);
      requests.push(this.sendRequest<ActionLogResponse>(HttpMethod.Get, `reports`, localBody));
    }
    return forkJoin(requests).pipe(
      map (responses => {
        let result: ActionLogResponse = [];
        for (const response of responses) {
          if (!response.success) {
            return null;
          }
          result = [...result, ...response.successResponse!];
        }

        return result;
      }),
    );
  }

  public resetApiKey(instance: string, adminUsername: string): Observable<ApiResponse<ResetApiKeyResponse>> {
    return this.sendRequest(HttpMethod.Patch, `whitelist/${instance}`, {
      return_new_key: true,
      admin_username: adminUsername,
    });
  }

  public getSolicitations(): Observable<ApiResponse<InstanceListResponse<SolicitationInstanceDetailResponse>>> {
    return this.sendRequest(HttpMethod.Get, `solicitations`);
  }

  public solicitGuarantee(guarantor: string | null = null, comment: string | null = null): Observable<ApiResponse<SuccessResponse>> {
    const body: {guarantor?: string, comment?: string} = {};
    if (guarantor) {
      body.guarantor = guarantor;
    }
    if (comment) {
      body.comment = comment;
    }

    return this.sendRequest(HttpMethod.Post, `solicitations`, body);
  }

  public tagInstance(tags: string[]): Observable<ApiResponse<ChangedResponse>> {
    return this.sendRequest(HttpMethod.Put, `tags`, {
      tags_csv: tags.join(','),
    });
  }

  public removeInstanceTags(tags: string[]): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Delete, `tags`, {
      tags_csv: tags.join(','),
    });
  }

  public getFediseerConfig(): Observable<ApiResponse<FediseerConfigResponse>> {
    return this.sendRequest(HttpMethod.Get, `config`);
  }

  public getFaq(language: string): Observable<ApiResponse<FaqEntryResponse[]>> {
    return this.sendRequest(HttpMethod.Get, `faq`, {lang: language});
  }

  public createRebuttal(sourceInstance: string, rebuttal: string): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Put, `rebuttals/${sourceInstance}`, {
      rebuttal: rebuttal,
    });
  }

  public updateRebuttal(sourceInstance: string, rebuttal: string): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Patch, `rebuttals/${sourceInstance}`, {
      rebuttal: rebuttal,
    });
  }

  public removeRebuttal(sourceInstance: string): Observable<ApiResponse<SuccessResponse>> {
    return this.sendRequest(HttpMethod.Delete, `rebuttals/${sourceInstance}`);
  }

  private sendRequest<T>(
    method: HttpMethod,
    endpoint: string,
    body: Record<string, string | number | null | boolean> | null = null,
    headers: Record<string, string> | null = null,
  ): Observable<ApiResponse<T>> {
    headers ??= {};
    headers['Client-Agent'] = `${environment.appName}:${environment.appVersion}:${environment.maintainer}`;
    if (this.authManager.currentInstanceSnapshot.apiKey) {
      headers['apikey'] ??= this.authManager.currentInstanceSnapshot.apiKey;
    }

    let url = this.createUrl(endpoint);
    if (method === HttpMethod.Get && body !== null) {
      for (const key of Object.keys(body)) {
        if (typeof body[key] !== 'string') {
          delete body[key];
        }
      }
      url += '?' + new URLSearchParams(body as Record<string, string>).toString();
    }

    return this.httpClient.request<T|ErrorResponse>(method, url, {
      body: method === HttpMethod.Get ? undefined : body ?? undefined,
      headers: headers,
      observe: 'response',
    }).pipe(
      timeout(this.requestTimeout),
      map (response => {
        return {
          success: response.ok,
          successResponse: response.ok ? response.body as T : undefined,
          errorResponse: !response.ok ? response.body as ErrorResponse : undefined,
          statusCode: response.status,
        };
      }),
      catchError((error: unknown) => of(this.failedResponse<T>(error))),
    );
  }

  /**
   * A dead connection and a timeout both arrive here as errors rather than as a response
   * with a body, so each one gets a message a reader can act on instead of a status code.
   */
  private failedResponse<T>(error: unknown): ApiResponse<T> {
    if (error instanceof TimeoutError) {
      return {
        success: false,
        errorResponse: {
          message: `The Fediseer api did not answer within ${Math.round(this.requestTimeout / 1000)} seconds. It may be overloaded; try again in a moment.`,
        },
        statusCode: 408,
      };
    }

    if (error instanceof HttpErrorResponse) {
      return {
        success: false,
        errorResponse: this.describeHttpError(error),
        statusCode: error.status,
      };
    }

    return {
      success: false,
      errorResponse: {message: 'The request could not be sent.'},
      statusCode: 0,
    };
  }

  private describeHttpError(error: HttpErrorResponse): ErrorResponse {
    // The api answers its own errors as {message: ...}, which is worth showing verbatim.
    const body = error.error as ErrorResponse | null;
    if (body !== null && typeof body === 'object' && typeof body.message === 'string') {
      return body;
    }

    if (error.status === 0) {
      return {
        message: 'The Fediseer api could not be reached. A dropped connection or a DNS problem is the usual cause.',
      };
    }

    return {message: `The api answered with status ${error.status}.`};
  }

  private createUrl(endpoint: string): string {
    return `${environment.apiUrl}/${environment.apiVersion}/${endpoint}`;
  }
}
