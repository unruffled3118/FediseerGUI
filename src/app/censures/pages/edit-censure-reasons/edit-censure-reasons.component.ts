import {Component, OnInit, DestroyRef, inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup, Validators} from "@angular/forms";
import {TitleService} from "../../../services/title.service";
import {MessageService} from "../../../services/message.service";
import {FediseerApiService} from "../../../services/fediseer-api.service";
import {ActivatedRoute, Router} from "@angular/router";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {toPromise} from "../../../types/resolvable";
import {ApiResponseHelperService} from "../../../services/api-response-helper.service";
import {map} from "rxjs";
import {NormalizedInstanceDetailResponse} from "../../../response/normalized-instance-detail.response";
import {CachedFediseerApiService} from "../../../services/cached-fediseer-api.service";
import {TranslatorService} from "../../../services/translator.service";

@Component({
    selector: 'app-edit-censure-reasons',
    templateUrl: './edit-censure-reasons.component.html',
    styleUrls: ['./edit-censure-reasons.component.scss'],
    standalone: false
})
export class EditCensureReasonsComponent implements OnInit {
  public form = new FormGroup({
    instance: new FormControl<string>({value: '', disabled: true}, [Validators.required]),
    reasons: new FormControl<string[]>([]),
    evidence: new FormControl<string | null>(null),
  });
  public loading = true;
  public availableReasons: string[] = [];

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly titleService: TitleService,
    private readonly messageService: MessageService,
    private readonly api: FediseerApiService,
    private readonly cachedApi: CachedFediseerApiService,
    private readonly router: Router,
    private readonly activatedRoute: ActivatedRoute,
    private readonly authManager: AuthenticationManagerService,
    private readonly apiResponseHelper: ApiResponseHelperService,
    private readonly translator: TranslatorService,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    this.titleService.title = this.translator.get('app.censures.update_reasons.title');

    this.activatedRoute.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async params => {
      const targetInstance = params['instance'] as string;
      let availableReasons = await toPromise(this.cachedApi.getUsedReasons());
      if (availableReasons === null) {
        this.messageService.createWarning(this.translator.get('error.reasons.autocompletion.fetch'));
        availableReasons = [];
      }
      this.availableReasons = availableReasons;

      const existing = await toPromise(
        this.cachedApi.getCensuresForInstance(targetInstance).pipe(
          map(response => {
            if (this.apiResponseHelper.handleErrors([response])) {
              return null;
            }

            const instance = response.successResponse!.instances.find(
              instance => instance.domain === this.authManager.currentInstanceSnapshot.name,
            );
            if (instance === undefined) {
              this.messageService.createError(this.translator.get('error.censures.instance_not_censured'));
              return null;
            }

            return instance;
          }),
        ),
      );

      if (existing === null) {
        this.loading = false;
        return;
      }

      this.form.patchValue({
        instance: existing.domain,
        reasons: NormalizedInstanceDetailResponse.fromInstanceDetail(existing).unmergedCensureReasons,
        evidence: NormalizedInstanceDetailResponse.fromInstanceDetail(existing).censuresEvidence,
      });
      this.loading = false;
    });
  }

  public async updateReasons(): Promise<void> {
    if (!this.form.valid) {
      this.messageService.createError(this.translator.get('error.form_invalid.generic'));
      return;
    }

    this.loading = true;
    this.api.updateCensure(
      this.form.controls.instance.value!,
      this.form.controls.reasons.value ? this.form.controls.reasons.value!.join(',') : null,
      this.form.controls.evidence.value,
    ).subscribe(response => {
      if (this.apiResponseHelper.handleErrors([response])) {
        this.loading = false;
        return;
      }

      this.cachedApi.clearCensuresByInstanceCache(this.authManager.currentInstanceSnapshot.name);
      this.cachedApi.clearReceivedCensureCache(this.form.controls.instance.value!);
      this.loading = false;
      this.router.navigateByUrl('/censures/my').then(() => {
        this.messageService.createSuccess(this.translator.get('app.censures.success.update'));
      });
    });
  }
}
