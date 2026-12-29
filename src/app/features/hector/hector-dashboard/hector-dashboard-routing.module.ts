import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { HectorDashboardComponent } from './hector-dashboard.component';

const routes: Routes = [

  {
    path: '',
    component: HectorDashboardComponent
  }

];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class HectorDashboardRoutingModule { }
