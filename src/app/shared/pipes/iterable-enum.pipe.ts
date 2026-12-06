import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
    name: 'iterableEnum',
    standalone: false
})
export class IterableEnumPipe implements PipeTransform {

  public transform(value: object): {key: string, value: string | number}[] {
    const allKeys = Object.keys(value);
    const record = value as Record<string, string | number>;

    return allKeys.map(key => ({
      key: key,
      value: record[key],
    }));
  }

}
