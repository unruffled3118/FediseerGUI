import {TestBed} from '@angular/core/testing';
import {of} from 'rxjs';
import {CensuredInstancesComponent} from './censured-instances.component';

describe('CensuredInstancesComponent', () => {
  it('aborts the load when the endorsed-instance lookup fails instead of querying with no domains', async () => {
    const component = TestBed.runInInjectionContext(() => new CensuredInstancesComponent(
      {title: ''} as never,
      {} as never,
      {
        getEndorsementsByInstances: () => of({success: false, errorResponse: {message: 'boom'}, statusCode: 500}),
      } as never,
      {} as never,
      {} as never,
      {currentInstanceSnapshot: {anonymous: false, name: 'my.example'}} as never,
      {} as never,
      {handleErrors: () => true} as never,
      {} as never,
    ));
    component.allSafelistedDomains = ['source.example'];
    component.filterForm.patchValue({instances: ['source.example'], includeEndorsed: true});

    const load = (component as unknown as {getSourceInstances: () => Promise<string[] | null>}).getSourceInstances();

    expect(await load).toBeNull();
  });
});
