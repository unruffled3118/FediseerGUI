import {NgModule} from '@angular/core';
import {BrowserModule, provideClientHydration} from '@angular/platform-browser';

import {AppRoutingModule} from './app-routing.module';
import {AppComponent} from './app.component';
import { provideHttpClient, withInterceptorsFromDi } from "@angular/common/http";
import {NotificationComponent} from './components/notification/notification.component';
import {HomePageComponent} from './pages/home-page/home-page.component';
import {SharedModule} from "./shared/shared.module";
import {FormsModule, ReactiveFormsModule} from "@angular/forms";
import {TranslocoRootModule} from './transloco-root.module';
import {defaultTranslocoMarkupTranspilers, provideTranslationMarkupTranspiler} from "ngx-transloco-markup";
import {CodeTagTranspiler} from "./services/transloco-transpiler/code-tag.transpiler";
import {NgOptimizedImage} from "@angular/common";

@NgModule({ declarations: [
        AppComponent,
        NotificationComponent,
        HomePageComponent
    ],
    bootstrap: [AppComponent], imports: [BrowserModule,
        AppRoutingModule,
        SharedModule,
        ReactiveFormsModule,
        TranslocoRootModule,
        NgOptimizedImage], providers: [
        provideClientHydration(),
        defaultTranslocoMarkupTranspilers(),
        provideTranslationMarkupTranspiler(CodeTagTranspiler),
        provideHttpClient(withInterceptorsFromDi()),
    ] })
export class AppModule { }
