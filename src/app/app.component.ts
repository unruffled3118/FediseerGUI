import {Component, ElementRef, HostListener, Inject, OnInit, TemplateRef, ViewChild} from '@angular/core';
import {TitleService} from "./services/title.service";
import {AuthenticationManagerService} from "./services/authentication-manager.service";
import {catchError, debounceTime, map, Observable, of, switchMap} from "rxjs";
import {Instance} from "./user/instance";
import {Resolvable} from "./types/resolvable";
import {MessageService, MessageType} from "./services/message.service";
import {NotificationType} from "./components/notification/notification.component";
import {NavigationEnd, Router} from "@angular/router";
import {FediseerApiService} from "./services/fediseer-api.service";
import {DOCUMENT} from "@angular/common";
import {environment} from "../environments/environment";
import {ApiResponseHelperService} from "./services/api-response-helper.service";
import {NgbModal, NgbModalRef} from "@ng-bootstrap/ng-bootstrap";
import {DatabaseService} from "./services/database.service";
import {TranslocoService} from "@jsverse/transloco";
import {CachedFediseerApiService} from "./services/cached-fediseer-api.service";
import {canSynchronizeBlocklist} from "./shared/helper/software";
import {FormControl, FormGroup} from "@angular/forms";

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    standalone: false
})
export class AppComponent implements OnInit {
  protected readonly NotificationType = NotificationType;
  protected readonly maintainer: string = environment.maintainer!;
  protected readonly appVersion: string = environment.appVersion;
  protected readonly sourceCodeLink: string = environment.sourceCodeLink;
  protected readonly donateLink: string = environment.donateLink;

  @ViewChild('sideMenu') private sideMenu: ElementRef<HTMLElement> | null = null;
  @ViewChild('sideMenuToggle') private sideMenuToggle: ElementRef<HTMLAnchorElement> | null = null;
  @ViewChild('searchWrapper') private searchWrapper: ElementRef<HTMLDivElement> | null = null;

  private switchAccountModal: NgbModalRef | null = null;

  private autoCollapse = 992;

  public darkModeEnabled = false;
  public title = 'Fediseer';
  public loggedInInstance: Observable<Instance> = this.authenticationManager.currentInstance;

  public errorNotifications: Resolvable<string>[] = [];
  public successNotifications: Resolvable<string>[] = [];
  public warningNotifications: Resolvable<string>[] = [];

  public endorsementsBadgeUrl: string | null = null;
  public guaranteesBadgeUrl: string | null = null;
  public software: string | null = null;
  public synchronizable = false;
  public maintainerLink: string | null = environment.maintainerUrl;
  public availableAccounts: Observable<Instance[]> = this.database.availableAccountsObservable;

  public availableLanguages: string[] = [];
  public selectedLanguage: string | null = null;

  public searchFocused = false;
  public searchResults: Record<string, {title: string, link: string}> = {};
  public searchForm = new FormGroup({
    searchContent: new FormControl(''),
  });

  constructor(
    private readonly titleService: TitleService,
    private readonly authenticationManager: AuthenticationManagerService,
    private readonly messageService: MessageService,
    private readonly router: Router,
    private readonly api: FediseerApiService,
    private readonly apiResponseHelper: ApiResponseHelperService,
    private readonly modalService: NgbModal,
    private readonly database: DatabaseService,
    private readonly transloco: TranslocoService,
    private readonly cachedApi: CachedFediseerApiService,
    @Inject(DOCUMENT) private readonly document: Document,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    this.cachedApi.sweepCaches();
    this.titleService.titleChanged.subscribe(title => this.title = title);

    // Several pages need the safelist for a domain dropdown, and asking for it costs seven
    // requests while the cache is cold. Warm it once here so those pages find it ready.
    this.cachedApi.getAllSafelistedDomains().subscribe({
      // Warming is best effort. A page that needs the list reports its own failure.
      error: () => { /* ignore */ },
    });

    this.availableLanguages = this.transloco.getAvailableLangs().map(value => typeof value === 'string' ? value : value.id);
    if (this.database.storedLanguage) {
      this.transloco.setActiveLang(this.database.storedLanguage);
      this.selectedLanguage = this.database.storedLanguage;
    } else if (typeof navigator !== 'undefined') {
      for (const language of navigator.languages.map(language => language.split("-")[0])) {
        if (this.availableLanguages.includes(language)) {
          this.transloco.setActiveLang(language);
          this.selectedLanguage = language;
          break;
        }
      }
    }
    this.selectedLanguage ??= this.transloco.config.defaultLang;

    const storedTheme = this.database.storedTheme;
    this.applyTheme(storedTheme ?? this.preferredTheme());
    if (storedTheme === null && typeof window !== 'undefined') {
      // Until the reader picks a side, follow the operating system as it changes.
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', event => {
        this.applyTheme(event.matches ? 'dark' : 'light');
      });
    }

    if (typeof window !== 'undefined' && window.outerWidth <= this.autoCollapse) {
      await this.toggleSideMenu();
    }

    this.messageService.messageReceived.subscribe(message => {
      switch (message.type) {
        case MessageType.Error:
          this.errorNotifications.push(message.message);
          break;
        case MessageType.Success:
          this.successNotifications.push(message.message);
          break;
        case MessageType.Warning:
          this.warningNotifications.push(message.message);
          break;
      }
    });
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.errorNotifications = [];
        this.successNotifications = [];
        this.warningNotifications = [];
        if (typeof window !== 'undefined' && window.outerWidth <= this.autoCollapse) {
          this.hideMenu();
        }
      }
    });
    this.authenticationManager.currentInstance.subscribe(instance => {
      this.endorsementsBadgeUrl = null;
      this.guaranteesBadgeUrl = null;
      this.software = null;
      this.synchronizable = false;

      if (instance.anonymous) {
        return;
      }

      this.loadBadges();

      this.cachedApi.getCurrentInstanceInfo(null, {clear: true}).subscribe(response => {
        if (this.apiResponseHelper.handleErrors([response])) {
          return;
        }

        this.software = response.successResponse!.software.toLowerCase();
        this.synchronizable = canSynchronizeBlocklist(this.software);
      });
    });

    this.searchForm.controls.searchContent.valueChanges.pipe(
      debounceTime(300),
      switchMap(searchText => {
        const query = (searchText ?? '').trim().toLowerCase();
        if (query === '') {
          return of({query: '', domains: [] as string[]});
        }

        return this.cachedApi.getAllSafelistedDomains().pipe(
          map (domains => ({
            query: query,
            domains: domains.filter(domain => domain.includes(query)),
          })),
          catchError(() => of({query: query, domains: [] as string[]})),
        );
      }),
    ).subscribe(({query, domains}) => {
      // Replace the object instead of mutating it so the pure keys pipe recomputes.
      const results: Record<string, {title: string, link: string}> = {};

      for (const domain of domains.slice(0, 20)) {
        results[domain] = {
          title: domain,
          link: `/instances/detail/${domain}`
        };
      }

      if (query !== '' && query.includes('.') && !results[query]) {
        results[query] = {
          title: query,
          link: `/instances/detail/${query}`
        };
      }

      this.searchResults = results;
    });
  }

  public async logout(removeFromAccounts = true): Promise<void> {
    if (removeFromAccounts) {
      this.database.removeAvailableAccount(this.authenticationManager.currentInstanceSnapshot);
    }
    this.cachedApi.clearCache();
    this.database.lemmyPassword = null;
    this.authenticationManager.logout();
    this.switchAccountModal?.close();
    await this.router.navigateByUrl('/auth/login');
  }

  public toggleTheme(): void {
    const theme = this.darkModeEnabled ? 'light' : 'dark';
    this.applyTheme(theme);
    this.database.storedTheme = theme;
  }

  private applyTheme(theme: string): void {
    const dark = theme === 'dark';
    this.darkModeEnabled = dark;
    // AdminLTE 4 and Bootstrap 5.3 theme by attribute, so the whole document follows suit.
    this.document.documentElement.setAttribute('data-bs-theme', dark ? 'dark' : 'light');
  }

  private preferredTheme(): string {
    if (typeof window === 'undefined') {
      return 'light';
    }

    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  public async toggleSideMenu(): Promise<void> {
    const body = this.document.body;
    if (body.classList.contains('sidebar-collapse')) {
      if (window.outerWidth <= this.autoCollapse) {
        body.classList.add('sidebar-open');
      }
      body.classList.remove('sidebar-collapse');
      body.classList.remove('sidebar-closed');
    } else {
      await this.hideMenu();
    }
  }

  @HostListener('body:click', ['$event'])
  public async onBodyClicked(event: Event): Promise<void> {
    if (this.sideMenu && this.sideMenuToggle) {
      if (this.sideMenu.nativeElement.contains((event.target as HTMLElement)) || this.sideMenuToggle.nativeElement.contains((event.target as HTMLElement))) {
        return;
      }
      if (window.outerWidth <= this.autoCollapse) {
        await this.hideMenu();
      }
    }
    if (this.searchWrapper) {
      if (this.searchWrapper.nativeElement.contains((event.target as HTMLElement))) {
        return;
      }
      this.searchFocused = false;
    }
  }

  @HostListener('document:keydown.escape')
  public onEscapePressed() {
    this.searchFocused = false;
  }

  private loadBadges(): void {
    this.cachedApi.getBadgeImage(this.api.endorsementsBadgeUrl).subscribe({
      next: image => this.endorsementsBadgeUrl = image,
      error: () => this.endorsementsBadgeUrl = null,
    });

    this.cachedApi.getBadgeImage(this.api.guaranteesBadgeUrl).subscribe({
      next: image => this.guaranteesBadgeUrl = image,
      error: () => this.guaranteesBadgeUrl = null,
    });
  }

  private async hideMenu(): Promise<void> {
    const body = this.document.body;
    if (window.outerWidth <= this.autoCollapse) {
      body.classList.remove('sidebar-open');
      body.classList.add('sidebar-closed');
    }
    body.classList.add('sidebar-collapse');
  }

  public async openSwitchAccountModal(modal: TemplateRef<unknown>) {
    try {
      this.switchAccountModal = this.modalService.open(modal, {ariaLabelledBy: 'modal-basic-title', windowClass: 'switchAccountModal'});
      await this.switchAccountModal.result;
      this.switchAccountModal = null;
    } catch {
      // NgbModal rejects the result when the user dismisses the dialog.
      this.switchAccountModal = null;
    }
  }

  public switchToInstance(instance: Instance): void {
    this.authenticationManager.currentInstance = instance;
    this.switchAccountModal?.close();
    this.cachedApi.getCurrentInstanceInfo(null, {clear: true});
    this.router.navigateByUrl('/');
  }

  public logoutFrom(instance: Instance) {
    this.database.removeAvailableAccount(instance);
    if (instance.name === this.authenticationManager.currentInstanceSnapshot.name) {
      this.logout();
    }
  }

  public changeLanguage(language: string) {
    this.transloco.setActiveLang(language);
    this.database.storedLanguage = language;
  }

  public focusSearch(): void {
    if (this.searchFocused) {
      return;
    }

    this.searchFocused = true;
    // Warm the domain list while the user types so the first keystroke has something to filter.
    this.cachedApi.getAllSafelistedDomains().subscribe({
      // Warming is best effort. If it fails the search fetches its own domains.
      error: () => { /* ignore */ },
    });
  }

  public async searchAnywhere(searchText: string) {
    const query = (searchText ?? '').trim().toLowerCase();
    if (query === '') {
      return;
    }

    this.searchFocused = false;
    await this.router.navigate(['/instances/detail', query]);
  }
}
