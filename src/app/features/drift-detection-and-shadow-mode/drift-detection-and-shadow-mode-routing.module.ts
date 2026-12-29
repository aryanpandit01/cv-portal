import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { DriftDetectionAndShadowModeComponent } from './drift-detection-and-shadow-mode.component';

const routes: Routes = [
  {
    path: '',
    component: DriftDetectionAndShadowModeComponent
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class DriftDetectionAndShadowModeRoutingModule {}
