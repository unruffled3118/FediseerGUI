import {NgModule} from '@angular/core';
import {BrowserModule, provideClientHydration} from '@angular/platform-browser';

import {AppRoutingModule} from './app-routing.module';
import {AppComponent} from './app.component';
import { provideHttpClient, withInterceptorsFromDi } from "@angular/common/http";
import {NotificationComponent} from './components/notification/notification.component';
import {HomePageComponent} from './pages/home-page/home-page.component';
import {SharedModule} from "./shared/shared.module";
import {ReactiveFormsModule} from "@angular/forms";
import {TranslocoRootModule} from './transloco-root.module';
import {
    defaultTranslocoMarkupTranspilers,
    provideLinkRenderer,
    provideTranslationMarkupTranspiler
} from "ngx-transloco-markup";
import {TranslocoRouterLinkRenderer} from "./services/transloco-router-link-renderer";
import {CodeTagTranspiler} from "./services/transloco-transpiler/code-tag.transpiler";
import {NgOptimizedImage} from "@angular/common";
import {environment} from "../environments/environment";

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
        // ng serve answers with a client rendered page, so hydration has nothing to attach
        // to there and Angular logs NG0505 on every load. Production builds keep it, which
        // is where the SSR entrypoint can actually deliver a server rendered document.
        ...(environment.production ? [provideClientHydration()] : []),
        defaultTranslocoMarkupTranspilers(),
        provideLinkRenderer(TranslocoRouterLinkRenderer),
        provideTranslationMarkupTranspiler(CodeTagTranspiler),
        provideHttpClient(withInterceptorsFromDi()),
    ] })
export class AppModule { }
