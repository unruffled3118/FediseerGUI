import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {fakeAsync, tick} from '@angular/core/testing';
import {firstValueFrom} from 'rxjs';
import {ApiResponse, FediseerApiService} from './fediseer-api.service';
import {FediseerConfigResponse} from '../response/fediseer-config.response';
import {SafelistedDomainsResponse} from '../response/safelisted-domains.response';

describe('FediseerApiService network failures', () => {
  let api: FediseerApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(FediseerApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.match(() => true));

  it('explains a dead connection instead of reporting status 0', async () => {
    const response = firstValueFrom(api.getFediseerConfig());
    // A browser reports a dropped connection as status 0 with a ProgressEvent body.
    http.expectOne(request => request.url.endsWith('/config'))
      .error(new ProgressEvent('error'), {status: 0, statusText: 'Unknown Error'});

    const result: ApiResponse<FediseerConfigResponse> = await response;
    expect(result.success).toBeFalse();
    expect(result.statusCode).toBe(0);
    expect(result.errorResponse!.message).toContain('could not be reached');
  });

  it('passes the api\'s own error message through', async () => {
    const response = firstValueFrom(api.getFediseerConfig());
    http.expectOne(request => request.url.endsWith('/config'))
      .flush({message: 'Not a valid api key'}, {status: 401, statusText: 'Unauthorized'});

    const result: ApiResponse<FediseerConfigResponse> = await response;
    expect(result.errorResponse!.message).toBe('Not a valid api key');
  });

  it('gives up on a request that never answers', fakeAsync(() => {
    let result: ApiResponse<FediseerConfigResponse> | undefined;
    api.getFediseerConfig().subscribe(response => result = response);
    http.expectOne(request => request.url.endsWith('/config'));

    tick(30_001);

    expect(result).toBeDefined();
    expect(result!.success).toBeFalse();
    expect(result!.statusCode).toBe(408);
    expect(result!.errorResponse!.message).toContain('did not answer');
  }));

  it('fails the whole safelist when a later page fails instead of returning a partial list', () => {
    const firstPage = Array.from({length: 100}, (_, index) => `instance${index}.example`);
    let result: ApiResponse<SafelistedDomainsResponse> | undefined;
    api.getAllSafelistedDomains().subscribe(response => result = response);

    const pageOne = http.expectOne(request => request.url.includes('/whitelist') && request.url.includes('page=1'));
    pageOne.flush({domains: firstPage, total: 150});

    const pageTwo = http.expectOne(request => request.url.includes('/whitelist') && request.url.includes('page=2'));
    pageTwo.flush({message: 'overflow'}, {status: 500, statusText: 'Server Error'});

    expect(result).toBeDefined();
    expect(result!.success).toBeFalse();
    expect(result!.statusCode).toBe(500);
    expect(result!.errorResponse!.message).toBe('overflow');
  });
});
