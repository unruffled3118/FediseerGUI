import {Component, Input, OnChanges, OnInit} from '@angular/core';
import {InstanceDetailResponse} from "../../../response/instance-detail.response";
import {Resolvable} from "../../../types/resolvable";

export type OriginalToStringCallback<T> = ((instance: T) => string);
export type NewToStringCallback<T> = ((instance: T) => string);

export type DiffRowState = 'added' | 'removed' | 'unchanged';

export interface DiffRow {
  instance: string;
  state: DiffRowState;
}

@Component({
    selector: 'app-blocklist-diff',
    templateUrl: './blocklist-diff.component.html',
    styleUrls: ['./blocklist-diff.component.scss'],
    standalone: false
})
export class BlocklistDiffComponent<TOriginalInstance, TNewInstance> implements OnInit, OnChanges {

  @Input() originalList: TOriginalInstance[] = [];
  @Input() newList: TNewInstance[] = [];

  @Input() purgeMode = false;

  @Input() originalToStringCallback: OriginalToStringCallback<TOriginalInstance> = instance => (instance as string);
  @Input() newToStringCallback: NewToStringCallback<TNewInstance> = (instance) => (instance as InstanceDetailResponse).domain;

  @Input() addedText: Resolvable<string> = 'This instance is only on Fediseer and not synchronized to your instance.';
  @Input() highlightRemoved = true;

  public rows: DiffRow[] = [];
  public added: string[] = [];
  public removed: string[] = [];
  public unchanged: string[] = [];
  public showUnchanged = false;

  public ngOnInit(): void {
    this.recalculate();
  }

  ngOnChanges(): void {
    this.recalculate();
  }

  public toggleUnchanged(): void {
    this.showUnchanged = !this.showUnchanged;
    this.recalculate();
  }

  private recalculate(): void {
    const originalInstances = this.originalList.map(item => this.originalToStringCallback(item));
    const newInstances = this.newList.map(item => this.newToStringCallback(item));

    this.added = newInstances.filter(item => !originalInstances.includes(item));
    this.removed = originalInstances.filter(item => !newInstances.includes(item));
    this.unchanged = originalInstances.filter(item => newInstances.includes(item));

    // Only the differences by default. A real blocklist runs to hundreds of domains and
    // the rows a reader is here to see are the handful that change; the untouched ones
    // stay one click away rather than burying them.
    this.rows = [
      ...this.added.map(instance => ({instance, state: 'added' as DiffRowState})),
      ...(this.highlightRemoved ? this.removed : []).map(instance => ({instance, state: 'removed' as DiffRowState})),
      ...(this.showUnchanged ? this.unchanged : []).map(instance => ({instance, state: 'unchanged' as DiffRowState})),
    ];
  }
}
