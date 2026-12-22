import {Component, DestroyRef, inject, OnInit} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute, Router} from "@angular/router";
import {TitleService} from "../../../services/title.service";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {Observable} from "rxjs";
import {Instance} from "../../../user/instance";
import {toPromise} from "../../../types/resolvable";
import {FediseerApiService} from "../../../services/fediseer-api.service";
import {ApiResponseHelperService} from "../../../services/api-response-helper.service";
import {NormalizedInstanceDetailResponse} from "../../../response/normalized-instance-detail.response";
import {MessageService} from "../../../services/message.service";
import {CachedFediseerApiService} from "../../../services/cached-fediseer-api.service";
import {InstanceMoveEvent} from "../../../shared/components/instance-move-to-list/instance-move-to-list.component";
import {int} from "../../../types/number";
import {updatePageList} from "../../../shared/helper/page-list";
import {canSynchronizeBlocklist} from "../../../shared/helper/software";

@Component({
    selector: 'app-my-hesitations',
    templateUrl: './my-hesitations.component.html',
    styleUrls: ['./my-hesitations.component.scss'],
    standalone: false
})
export class MyHesitationsComponent implements OnInit {
  public loading = true;
  public instances: NormalizedInstanceDetailResponse[] = [];
  public guaranteed = false;
  public instance: Observable<Instance> = this.authManager.currentInstance;
  public software: string | null = null;
  public synchronizable = false;

  public currentPage: int = 1;
  public maxPage = 1;
  public pages: int[] = [];
  public lastPageReached = false;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly titleService: TitleService,
    private readonly authManager: AuthenticationManagerService,
    private readonly api: FediseerApiService,
    private readonly cachedApi: CachedFediseerApiService,
    private readonly apiResponseHelper: ApiResponseHelperService,
    private readonly messageService: MessageService,
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
  ) {
  }

  public ngOnInit(): void {
    this.titleService.title = 'My hesitations';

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

  public async cancelHesitation(instance: string): Promise<void> {
    this.loading = true;

    const response = await toPromise(this.api.cancelHesitation(instance));
    if (!response.success) {
      this.messageService.createError(`There was an error: ${response.errorResponse!.message}`);
      this.loading = false;
      return;
    }

    this.cachedApi.clearHesitationsByInstanceCache(this.authManager.currentInstanceSnapshot.name);
    await this.loadPage();
  }

  public async onMovingInstanceFailed(event: InstanceMoveEvent) {
    this.messageService.createError(`Failed moving the instance ${event.instance}. Please reload the page to see whether it was removed from your hesitations or not.`);
    this.loading = false;
  }

  public async onInstanceMoved(event: InstanceMoveEvent) {
    this.instances = this.instances.filter(
      hesitatedInstance => hesitatedInstance.domain !== event.instance,
    );
    this.loading = false;
  }

  private async loadPage(): Promise<void> {
    this.loading = true;

    const response = await toPromise(this.cachedApi.getHesitationsByInstances(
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
    this.synchronizable = canSynchronizeBlocklist(this.software);
  }
}
