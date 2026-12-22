import {TestBed} from '@angular/core/testing';
import {of} from 'rxjs';
import {EditCensureReasonsComponent} from './edit-censure-reasons.component';

describe('EditCensureReasonsComponent', () => {
  const flush = async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  };

  it('edits the censure against the censured domain, not its own instance', async () => {
    const updateCensure = jasmine.createSpy('updateCensure').and.returnValue(of({
      success: true,
      successResponse: {message: 'OK'},
      statusCode: 200,
    }));
    const censuredInstance = {
      domain: 'my.example',
      censure_reasons: ['spam'],
      censure_evidence: ['evidence'],
    };

    const component = TestBed.runInInjectionContext(() => new EditCensureReasonsComponent(
      {get: (key: string) => key} as never,
      {createError: () => undefined, createWarning: () => undefined, createSuccess: () => undefined} as never,
      {updateCensure} as never,
      {
        getUsedReasons: () => of([]),
        getCensuresForInstance: () => of({
          success: true,
          successResponse: {instances: [censuredInstance], total: 1},
          statusCode: 200,
        }),
        clearCensuresByInstanceCache: () => undefined,
        clearReceivedCensureCache: () => undefined,
      } as never,
      {navigateByUrl: () => Promise.resolve(true)} as never,
      {params: of({instance: 'target.example'})} as never,
      {currentInstanceSnapshot: {name: 'my.example'}} as never,
      {handleErrors: () => false} as never,
      {get: (key: string) => key} as never,
    ));

    component.ngOnInit();
    await flush();

    expect(component.form.controls.instance.value).toBe('target.example');
    expect(component.form.controls.reasons.value).toEqual(['spam']);

    await component.updateReasons();

    expect(updateCensure).toHaveBeenCalledWith('target.example', 'spam', 'evidence');
  });
});
