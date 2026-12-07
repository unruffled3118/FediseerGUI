import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {RouterModule, Routes} from "@angular/router";
import {BadgesComponent} from './pages/badges/badges.component';
import {SharedModule} from "../shared/shared.module";

const routes: Routes = [
  {
    path: '',
    component: BadgesComponent,
  }
];

@NgModule({
  declarations: [
    BadgesComponent
  ],
  imports: [
    CommonModule,
    RouterModule.forChild(routes),
    SharedModule,
  ]
})
export class BadgesModule { }
