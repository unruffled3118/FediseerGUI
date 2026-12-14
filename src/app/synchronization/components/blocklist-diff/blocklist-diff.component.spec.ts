import {BlocklistDiffComponent} from "./blocklist-diff.component";

describe('BlocklistDiffComponent', () => {
  const build = (original: string[], fresh: string[]): BlocklistDiffComponent<string, string> => {
    const component = new BlocklistDiffComponent<string, string>();
    component.originalList = original;
    component.newList = fresh;
    component.originalToStringCallback = instance => instance;
    component.newToStringCallback = instance => instance;
    component.ngOnChanges();

    return component;
  };

  it('splits the lists into added, removed and unchanged', () => {
    const component = build(['a.example', 'b.example', 'c.example'], ['b.example', 'c.example', 'd.example']);

    expect(component.added).toEqual(['d.example']);
    expect(component.removed).toEqual(['a.example']);
    expect(component.unchanged).toEqual(['b.example', 'c.example']);
  });

  it('shows only the differences until the unchanged rows are asked for', () => {
    const component = build(['a.example', 'b.example'], ['b.example', 'c.example']);

    expect(component.rows).toEqual([
      {instance: 'c.example', state: 'added'},
      {instance: 'a.example', state: 'removed'},
    ]);

    component.toggleUnchanged();

    expect(component.rows).toEqual([
      {instance: 'c.example', state: 'added'},
      {instance: 'a.example', state: 'removed'},
      {instance: 'b.example', state: 'unchanged'},
    ]);
  });

  it('leaves removals out when the direction cannot remove anything', () => {
    const component = build(['a.example'], ['a.example', 'b.example']);
    component.highlightRemoved = false;
    component.ngOnChanges();

    expect(component.removed).toEqual([]);
    expect(component.rows).toEqual([{instance: 'b.example', state: 'added'}]);
  });
});
