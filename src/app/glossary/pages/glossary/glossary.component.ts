import {AfterViewInit, Component, OnInit, DestroyRef, inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {TitleService} from "../../../services/title.service";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {Instance} from "../../../user/instance";
import {ActivatedRoute} from "@angular/router";
import {TranslatorService} from "../../../services/translator.service";

@Component({
    selector: 'app-glossary',
    templateUrl: './glossary.component.html',
    styleUrls: ['./glossary.component.scss'],
    standalone: false
})
export class GlossaryComponent implements OnInit, AfterViewInit {
  public currentInstance: Instance = this.authManager.currentInstanceSnapshot;

  private fragment: string | null = null;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly titleService: TitleService,
    private readonly authManager: AuthenticationManagerService,
    private readonly route: ActivatedRoute,
    private readonly translator: TranslatorService,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    this.titleService.title = this.translator.get('app.glossary');
    this.route.fragment.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(fragment => { this.fragment = fragment; });
  }

  public async ngAfterViewInit(): Promise<void> {
    if (!this.fragment) {
      return;
    }

    const element = document.querySelector(`#${this.fragment}`);
    if (element === null) {
      return;
    }
    element.scrollIntoView();
  }
}
