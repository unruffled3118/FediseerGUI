import {Component, OnInit} from '@angular/core';
import {TranslocoService} from "@jsverse/transloco";
import {TitleService} from "../../../services/title.service";
import {ApiResponseHelperService} from "../../../services/api-response-helper.service";
import {FediseerApiService} from "../../../services/fediseer-api.service";
import {toPromise} from "../../../types/resolvable";
import {FaqEntryResponse} from "../../../response/faq-entry.response";
import {markdownToHtml} from "../../../shared/helper/markdown";

/** The api keys the FAQ by ISO 639-3 code and only ships English, German and Greek. */
const FAQ_LANGUAGES: Record<string, string> = {
  en: 'eng',
  de: 'deu',
  el: 'ell',
};

interface FaqGroup {
  category: string;
  entries: FaqEntryResponse[];
}

@Component({
    selector: 'app-faq',
    templateUrl: './faq.component.html',
    styleUrls: ['./faq.component.scss'],
    standalone: false
})
export class FaqComponent implements OnInit {
  public loading = true;
  public groups: FaqGroup[] = [];
  public anyUntranslated = false;

  constructor(
    private readonly titleService: TitleService,
    private readonly api: FediseerApiService,
    private readonly apiResponseHelper: ApiResponseHelperService,
    private readonly transloco: TranslocoService,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    this.titleService.title = 'FAQ';

    // The api rejects a language it has no FAQ for, so an untranslated interface reads English.
    const language = FAQ_LANGUAGES[this.transloco.getActiveLang()] ?? 'eng';
    const response = await toPromise(this.api.getFaq(language));
    if (this.apiResponseHelper.handleErrors([response])) {
      this.loading = false;
      return;
    }

    this.anyUntranslated = response.successResponse!.some(entry => !entry.translated);
    this.groups = this.group(response.successResponse!);
    this.loading = false;
  }

  public document(entry: FaqEntryResponse): string {
    return markdownToHtml(entry.document);
  }

  private group(entries: FaqEntryResponse[]): FaqGroup[] {
    const groups: FaqGroup[] = [];
    for (const entry of entries) {
      const category = entry.category_translated || entry.category;
      let group = groups.find(candidate => candidate.category === category);
      if (group === undefined) {
        group = {category: category, entries: []};
        groups.push(group);
      }
      group.entries.push(entry);
    }

    return groups;
  }
}
