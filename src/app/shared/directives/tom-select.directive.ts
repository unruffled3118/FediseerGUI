import {AfterViewInit, Directive, ElementRef, Input} from '@angular/core';
import TomSelect from "tom-select";

@Directive({
    // Mirrors the name of the tom-select library and marks which native selects it should enhance.
    // eslint-disable-next-line @angular-eslint/directive-selector
    selector: 'select[tom-select]',
    standalone: false
})
export class TomSelectDirective implements AfterViewInit {

  @Input() maxItems: number | null = 1;
  @Input() create = false;

  constructor(
    private readonly element: ElementRef<HTMLSelectElement>,
  ) {
  }

  public async ngAfterViewInit(): Promise<void> {
    new TomSelect(this.element.nativeElement, {
      create: this.create,
      maxItems: this.maxItems,
    });
  }

}
