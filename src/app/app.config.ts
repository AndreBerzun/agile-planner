import { ApplicationConfig, inject, LOCALE_ID, provideAppInitializer, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideAnimations } from '@angular/platform-browser/animations';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { dateFormat } from './shared/services/constants';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE } from '@angular/material/core';
import { MomentDateAdapter } from '@angular/material-moment-adapter';
import { VaultPort } from './shared/vault/vault-port';
import { ElectronVaultPort, PlannerBridge } from './shared/vault/electron-vault-port';
import { MemoryVaultPort } from './shared/vault/memory-vault-port';
import { StateService } from './shared/services/state.service';

registerLocaleData(localeDe);

const MY_DATE_FORMAT = {
  parse: {
    dateInput: dateFormat,
  },
  display: {
    dateInput: dateFormat,
    monthYearLabel: 'MMM YYYY',
    dateA11yLabel: 'LL',
    monthYearA11yLabel: 'MMMM YYYY',
  },
};

function vaultPort(): VaultPort {
  const bridge = (window as { planner?: PlannerBridge }).planner;
  return bridge ? new ElectronVaultPort(bridge) : new MemoryVaultPort();
}

class MyDateAdapter extends MomentDateAdapter {

  override getFirstDayOfWeek(): number {
    return 1;
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({eventCoalescing: true}),
    provideRouter(routes),
    provideAnimations(),
    {provide: DateAdapter, useClass: MyDateAdapter},
    {provide: MAT_DATE_FORMATS, useValue: MY_DATE_FORMAT},
    {provide: MAT_DATE_LOCALE, useValue: 'de-DE'},
    {provide: LOCALE_ID, useValue: 'de-DE'},
    {provide: VaultPort, useFactory: vaultPort},
    provideAppInitializer(() => inject(StateService).load())
  ]
};
