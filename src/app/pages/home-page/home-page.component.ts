import {Component, OnInit} from '@angular/core';
import {TitleService} from "../../services/title.service";
import {AuthenticationManagerService} from "../../services/authentication-manager.service";
import {Instance} from "../../user/instance";
import {InstanceDetailResponse} from "../../response/instance-detail.response";
import {CachedFediseerApiService} from "../../services/cached-fediseer-api.service";

@Component({
    selector: 'app-home-page',
    templateUrl: './home-page.component.html',
    styleUrls: ['./home-page.component.scss'],
    standalone: false
})
export class HomePageComponent implements OnInit {
  public currentInstance: Instance = this.authManager.currentInstanceSnapshot;
  public currentInstanceDetail: InstanceDetailResponse | null = null;

  constructor(
    private readonly titleService: TitleService,
    private readonly authManager: AuthenticationManagerService,
    private readonly cachedApi: CachedFediseerApiService,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    this.titleService.title = 'Fediseer';

    // An anonymous session has no instance for the api to find, and find_instance
    // answers 400 without a key. The home page needs nothing from that response
    // in that case, so do not ask.
    if (this.authManager.currentInstanceSnapshot.anonymous) {
      return;
    }

    this.cachedApi.getCurrentInstanceInfo().subscribe(response => {
      if (!response.success) {
        return;
      }

      this.currentInstanceDetail = response.successResponse!;
    });
  }
}
