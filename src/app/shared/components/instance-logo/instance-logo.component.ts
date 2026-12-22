import {Component, OnInit} from '@angular/core';
import {LemmyApiService} from "../../../services/lemmy-api.service";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {CachedFediseerApiService} from "../../../services/cached-fediseer-api.service";
import {PermanentCacheService} from "../../../services/cache/permanent-cache.service";
import {hasCompatSiteApi} from "../../helper/software";
import {toPromise} from "../../../types/resolvable";

@Component({
    selector: 'app-instance-logo',
    templateUrl: './instance-logo.component.html',
    styleUrls: ['./instance-logo.component.scss'],
    standalone: false
})
export class InstanceLogoComponent implements OnInit {
  private readonly cacheFor: number = 3600;
  private readonly defaultSource = '/assets/logo.png';

  public source: string = this.defaultSource;

  constructor(
    private readonly authManager: AuthenticationManagerService,
    private readonly fediseerApi: CachedFediseerApiService,
    private readonly cache: PermanentCacheService,
    private readonly lemmyApi: LemmyApiService,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    this.authManager.currentInstance.subscribe(async instance => {
      // An anonymous session has no instance for the api to find: find_instance
      // answers 400 without a key. Keep the built-in mark instead of asking.
      if (instance.anonymous) {
        this.source = this.defaultSource;
        return;
      }

      const cacheItem = this.cache.getItem<string>(`instance.${instance.name}.logo`);
      if (cacheItem.isHit) {
        this.source = cacheItem.value!;
        return;
      }
      const detail = await toPromise(this.fediseerApi.getCurrentInstanceInfo());
      if (!detail.success) {
        this.source = this.defaultSource;
        return;
      }

      let source: string | null = null;
      const software = detail.successResponse!.software.toLowerCase();
      if (hasCompatSiteApi(software)) {
        source = await this.getIconForLemmy(detail.successResponse!.domain);
      }

      if (source === null) {
        this.source = this.defaultSource;
        return;
      }

      cacheItem.value = source;
      cacheItem.expiresAt = new Date(new Date().getTime() + (this.cacheFor * 1_000));
      this.cache.save(cacheItem);

      this.source = source;
    });
  }

  private async getIconForLemmy(instance: string): Promise<string | null> {
    return (await toPromise(this.lemmyApi.getSiteInfo(instance))).site_view.site.icon ?? null;
  }
}
