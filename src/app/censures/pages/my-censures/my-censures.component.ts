import {Component, DestroyRef, inject, OnInit} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute, Router} from "@angular/router";
import {TitleService} from "../../../services/title.service";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {FediseerApiService} from "../../../services/fediseer-api.service";
import {MessageService} from "../../../services/message.service";
import {Observable} from "rxjs";
import {Instance} from "../../../user/instance";
import {toPromise} from "../../../types/resolvable";
import {ApiResponseHelperService} from "../../../services/api-response-helper.service";
import {NormalizedInstanceDetailResponse} from "../../../response/normalized-instance-detail.response";
import {CachedFediseerApiService} from "../../../services/cached-fediseer-api.service";
import {InstanceMoveEvent} from "../../../shared/components/instance-move-to-list/instance-move-to-list.component";
import {TranslatorService} from "../../../services/translator.service";
import {int} from "../../../types/number";
import {updatePageList} from "../../../shared/helper/page-list";
import {isLemmyFamily} from "../../../shared/helper/software";

@Component({
    selector: 'app-my-censures',
    templateUrl: './my-censures.component.html',
    styleUrls: ['./my-censures.component.scss'],
    standalone: false
})
export class MyCensuresComponent implements OnInit {
  public instances: NormalizedInstanceDetailResponse[] = [];
  public instance: Observable<Instance> = this.authManager.currentInstance;
  public guaranteed = false;
  public loading = true;
  public software: string | null = null;
  public lemmyFamily = false;
  public lemmyFamilyLabel = '';

  public currentPage: int = 1;
  public maxPage = 1;
  public pages: int[] = [];
  public lastPageReached = false;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly titleService: TitleService,
    private readonly authManager: AuthenticationManagerService,
    private readonly api: FediseerApiService,
    private readonly messageService: MessageService,
    private readonly apiResponseHelper: ApiResponseHelperService,
    private readonly cachedApi: CachedFediseerApiService,
    private readonly translator: TranslatorService,
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
  ) {
  }

  public ngOnInit(): void {
    this.titleService.title = this.translator.get('app.censures.my.title');

    this.loadInstanceInfo();

    this.activatedRoute.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(query => {
      this.currentPage = query['page'] ? Number(query['page']) : 1;
      this.loadPage();
    });
  }

  public async goToPage(page: int): Promise<void> {
    if (page < 1) {
      return;
    }

    await this.router.navigate([], {
      relativeTo: this.activatedRoute,
      queryParams: {page: page},
      queryParamsHandling: 'merge',
    });
  }

  public async onMovingInstanceFailed(event: InstanceMoveEvent) {
    this.messageService.createError(this.translator.get('error.censures.moving_failed', {
      instance: event.instance,
    }));
    this.loading = false;
  }

  public async onInstanceMoved(event: InstanceMoveEvent) {
    this.instances = this.instances.filter(
      censuredInstance => censuredInstance.domain !== event.instance,
    );
    this.loading = false;
  }

  private async loadPage(): Promise<void> {
    this.loading = true;

    const response = await toPromise(this.cachedApi.getCensuresByInstances(
      [this.authManager.currentInstanceSnapshot.name],
      this.currentPage,
    ));
    if (this.apiResponseHelper.handleErrors([response])) {
      this.loading = false;
      return;
    }

    this.instances = response.successResponse!.instances
      .map(instance => NormalizedInstanceDetailResponse.fromInstanceDetail(instance));
    this.lastPageReached = this.instances.length !== this.api.defaultPerPage;
    this.pages = updatePageList(this.pages, this.currentPage, !this.lastPageReached);
    this.maxPage = Math.max(...this.pages);

    this.loading = false;
  }

  private async loadInstanceInfo(): Promise<void> {
    const response = await toPromise(this.cachedApi.getCurrentInstanceInfo());
    if (this.apiResponseHelper.handleErrors([response])) {
      return;
    }

    this.guaranteed = response.successResponse!.guarantor !== undefined;
    this.software = response.successResponse!.software.toLowerCase();
    this.lemmyFamily = isLemmyFamily(this.software);
    this.lemmyFamilyLabel = this.software === 'pylova' ? 'PyLova' : 'Lemmy';
  }
}
