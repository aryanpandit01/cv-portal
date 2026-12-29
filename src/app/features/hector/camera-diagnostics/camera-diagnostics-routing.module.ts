import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CameraDiagnosticsComponent } from './camera-diagnostics.component';

const routes: Routes = [
  {
    path: '',
    component: CameraDiagnosticsComponent
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class CameraDiagnosticsRoutingModule { }
