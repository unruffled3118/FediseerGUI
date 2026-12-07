import {Component, OnInit} from '@angular/core';
import {TitleService} from "../../../services/title.service";
import {FediseerApiService} from "../../../services/fediseer-api.service";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {MessageService} from "../../../services/message.service";
import {copyToClipboard} from "../../../shared/helper/clipboard";

/** The api renders the style from an enum name, so ICON has to be upper case. */
const ICON_ONLY = '?style=ICON';

interface BadgeVariant {
  key: string;
  badgeLabelKey: string;
  styleLabelKey: string;
  url: string;
}

@Component({
    selector: 'app-badges',
    templateUrl: './badges.component.html',
    styleUrls: ['./badges.component.scss'],
    standalone: false
})
export class BadgesComponent implements OnInit {
  public anonymous = true;
  public instance = '';
  public variants: BadgeVariant[] = [];

  constructor(
    private readonly titleService: TitleService,
    private readonly api: FediseerApiService,
    private readonly authManager: AuthenticationManagerService,
    private readonly messageService: MessageService,
  ) {
  }

  public ngOnInit(): void {
    this.titleService.title = 'Badges';

    const snapshot = this.authManager.currentInstanceSnapshot;
    this.anonymous = snapshot.anonymous;
    this.instance = snapshot.name;
    if (this.anonymous) {
      return;
    }

    // The api only implements the icon only style for endorsements. GuaranteeBadge takes no
    // style argument and ignores the query, so offering it would show the full badge twice.
    this.variants = [
      this.variant('guarantee-full', 'app.badges.guarantee', 'app.badges.style.full', this.api.guaranteesBadgeUrl),
      this.variant('endorsement-full', 'app.badges.endorsement', 'app.badges.style.full', this.api.endorsementsBadgeUrl),
      this.variant('endorsement-icon', 'app.badges.endorsement', 'app.badges.style.icon', this.api.endorsementsBadgeUrl + ICON_ONLY),
    ];
  }

  /** The alt text stays out of the translations so the snippet reads the same everywhere. */
  public snippet(variant: BadgeVariant): string {
    return `![${this.instance} on Fediseer](${variant.url})`;
  }

  public async copy(variant: BadgeVariant): Promise<void> {
    if (await copyToClipboard(this.snippet(variant))) {
      this.messageService.createSuccess('The badge markdown is on your clipboard.');
      return;
    }

    this.messageService.createError('Could not reach the clipboard. Select the markdown and copy it by hand.');
  }

  private variant(key: string, badgeLabelKey: string, styleLabelKey: string, url: string): BadgeVariant {
    return {key: key, badgeLabelKey: badgeLabelKey, styleLabelKey: styleLabelKey, url: url};
  }
}
