import {Injectable} from '@angular/core';

interface Links {
  next?: string;
  prev?: string;
}

@Injectable({
  providedIn: 'root'
})
export class MastodonLinkParserService {
  public getLinks(rawHeader: string): Links {
    const result: Links = {};

    for (const link of rawHeader.split(',')) {
      const match = link.match(/<([^>]+)>\s*;\s*rel="?(next|prev)"?/i);
      if (match === null) {
        continue;
      }

      const relation = match[2].toLowerCase() as 'next' | 'prev';
      result[relation] = match[1];
    }

    return result;
  }
}
