import {TestBed} from '@angular/core/testing';
import {ApiResponseHelperService} from './api-response-helper.service';
import {MessageService, MessageType} from './message.service';
import {ApiResponse} from './fediseer-api.service';

describe('ApiResponseHelperService', () => {
  let helper: ApiResponseHelperService;
  let messages: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    helper = TestBed.inject(ApiResponseHelperService);
    messages = spyOn(TestBed.inject(MessageService), 'create');
  });

  const failed = (message: string): ApiResponse<unknown> => ({
    success: false,
    errorResponse: {message},
    statusCode: 0,
  });

  it('reports nothing when every response succeeded', () => {
    const responses: ApiResponse<unknown>[] = [{success: true, successResponse: 1, statusCode: 200}];

    expect(helper.handleErrors(responses)).toBeFalse();
    expect(messages).not.toHaveBeenCalled();
  });

  it('reports one failure once', () => {
    expect(helper.handleErrors([failed('boom')])).toBeTrue();
    expect(messages).toHaveBeenCalledTimes(1);
    expect(messages).toHaveBeenCalledWith('There was an api error: boom', MessageType.Error);
  });

  it('collapses the same message from several requests into one', () => {
    // A dead connection fails every request on the page with the same text.
    const responses = [failed('api is down'), failed('api is down'), failed('api is down')];

    expect(helper.handleErrors(responses)).toBeTrue();
    expect(messages).toHaveBeenCalledTimes(1);
  });

  it('still reports distinct messages separately', () => {
    expect(helper.handleErrors([failed('first'), failed('second')])).toBeTrue();
    expect(messages).toHaveBeenCalledTimes(2);
  });

  it('falls back to the status code when the api sent no message', () => {
    const response: ApiResponse<unknown> = {success: false, statusCode: 503};

    expect(helper.handleErrors([response])).toBeTrue();
    expect(messages).toHaveBeenCalledWith(
      'There was an api error: The request failed with status 503.',
      MessageType.Error,
    );
  });
});
