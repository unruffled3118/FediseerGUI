import { Component } from '@angular/core';
import {TranslocoService} from "@jsverse/transloco";
import {TitleService} from "../../../services/title.service";

@Component({
    selector: 'app-loader',
    templateUrl: './loader.component.html',
    styleUrls: ['./loader.component.scss'],
    standalone: false
})
export class LoaderComponent {
  constructor(
    private readonly titleService: TitleService,
    private readonly transloco: TranslocoService,
  ) {
  }

  /**
   * A bare spinner leaves the reader guessing, and the page title is already set by the
   * time a page starts fetching, so the spinner can say what it is waiting for.
   */
  public get message(): string {
    // Page titles read 'domain | Instance detail'; the first part is what is loading.
    const title = this.titleService.title.split('|')[0].trim();
    if (!title) {
      return this.transloco.translate('app.loading');
    }

    return this.transloco.translate('app.loading.what', {what: title});
  }
}
