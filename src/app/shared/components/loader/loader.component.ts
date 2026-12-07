import {Component, inject} from '@angular/core';
import {map, Observable, startWith, switchMap} from 'rxjs';
import {TitleService} from "../../../services/title.service";
import {TranslatorService} from "../../../services/translator.service";

@Component({
    selector: 'app-loader',
    templateUrl: './loader.component.html',
    styleUrls: ['./loader.component.scss'],
    standalone: false
})
export class LoaderComponent {
  private readonly titleService = inject(TitleService);
  private readonly translator = inject(TranslatorService);

  /**
   * TranslatorService waits until the language is in memory before it answers. Asking
   * transloco directly during the first render logged "Missing translation" instead,
   * because the dictionary had not been fetched yet.
   */
  public readonly message$: Observable<string> = this.titleService.titleChanged.pipe(
    // A page sets its title a moment after this component exists, so waiting for the
    // change is what keeps the text from naming the previous page.
    startWith(this.titleService.title),
    map(title => title.split('|')[0].trim()),
    switchMap(title => title.length === 0
      ? this.translator.get('app.loading')
      : this.translator.get('app.loading.what', {what: title})),
  );
}
