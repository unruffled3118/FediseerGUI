import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {LemmyApiService} from './lemmy-api.service';

describe('LemmyApiService', () => {
  let api: LemmyApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(LemmyApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('walks the v4 blocked list page by page with the cursor', async () => {
    const result = firstValueFrom(api.getBlockedInstancesV4('lemmy.example'));

    const first = http.expectOne(request => request.url === 'https://lemmy.example/api/v4/federated_instances');
    expect(first.request.params.get('kind')).toBe('blocked');
    expect(first.request.params.get('limit')).toBe('50');
    expect(first.request.params.has('page_cursor')).toBeFalse();
    first.flush({
      items: [{instance: {domain: 'a.example'}}, {instance: {domain: 'b.example'}}],
      next_page: 'cursor-2',
      prev_page: null,
    });

    const second = http.expectOne(request => request.url === 'https://lemmy.example/api/v4/federated_instances');
    expect(second.request.params.get('page_cursor')).toBe('cursor-2');
    second.flush({
      items: [{instance: {domain: 'c.example'}}],
      next_page: null,
      prev_page: 'cursor-1',
    });

    expect(await result).toEqual(['a.example', 'b.example', 'c.example']);
  });

  it('sends the v4 block call with the domain, flag and reason', async () => {
    const result = firstValueFrom(api.setInstanceBlockedV4('lemmy.example', 'jwt-token', 'bad.example', true));

    const request = http.expectOne('https://lemmy.example/api/v4/admin/instance/block');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('authorization')).toBe('Bearer jwt-token');
    expect(request.request.body).toEqual({
      instance: 'bad.example',
      block: true,
      reason: 'Blocked by Fediseer synchronisation',
    });
    request.flush({});

    await result;
  });

  it('keeps the 0.19 blocklist update in one v3 site put', async () => {
    const result = firstValueFrom(api.updateBlocklistV3('lemmy.example', 'jwt-token', ['bad.example']));

    const request = http.expectOne('https://lemmy.example/api/v3/site');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({blocked_instances: ['bad.example']});
    request.flush({});

    await result;
  });
});
