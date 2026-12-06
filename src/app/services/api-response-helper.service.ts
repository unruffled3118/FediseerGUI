import {Injectable} from '@angular/core';
import {MessageService, MessageType} from "./message.service";
import {ApiResponse} from "./fediseer-api.service";

@Injectable({
  providedIn: 'root'
})
export class ApiResponseHelperService {
  constructor(
    private readonly messageService: MessageService,
  ) {
  }

  public handleErrors(responses: ApiResponse<unknown>[], mode: MessageType): boolean;
  public handleErrors(responses: ApiResponse<unknown>[]): boolean;
  public handleErrors(responses: ApiResponse<unknown>, mode: MessageType): boolean;
  public handleErrors(responses: ApiResponse<unknown>): boolean;

  public handleErrors(responses: ApiResponse<unknown>[] | ApiResponse<unknown>, mode: MessageType = MessageType.Error): boolean {
    if (!Array.isArray(responses)) {
      responses = [responses];
    }
    let hasErrors = false;
    for (const response of responses) {
      if (!response.success) {
        const message = response.errorResponse?.message ?? `The request failed with status ${response.statusCode}.`;
        this.messageService.create(`There was an api error: ${message}`, mode);
        hasErrors = true;
      }
    }

    return hasErrors;
  }
}
