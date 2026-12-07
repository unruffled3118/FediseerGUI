import {Injectable} from '@angular/core';
import {Router} from '@angular/router';
import {LinkRenderer} from 'ngx-transloco-markup';

/** Translation values address routes as {route: ['instances', 'safelisted']}. */
export interface RouterLinkValue {
  route: string[];
}

@Injectable({
  providedIn: 'root'
})
export class TranslocoRouterLinkRenderer extends LinkRenderer<RouterLinkValue> {
  constructor(
    private readonly router: Router,
  ) {
    super();
  }

  public supports(link: unknown): link is RouterLinkValue {
    if (typeof link !== 'object' || link === null) {
      return false;
    }

    return Array.isArray((link as RouterLinkValue).route);
  }

  public render(link: RouterLinkValue, targetElement: HTMLAnchorElement): void {
    // The href keeps middle click, keyboard and screen readers working, while a normal
    // click stays inside the router instead of reloading the whole application.
    targetElement.setAttribute('href', this.router.serializeUrl(this.router.createUrlTree(link.route)));
    targetElement.addEventListener('click', (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      event.preventDefault();
      void this.router.navigate(link.route);
    });
  }
}
