import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { OperatorFeedbackLoopComponent } from './operator-feedback-loop.component';

const routes: Routes = [
  {
    path: '',
    component: OperatorFeedbackLoopComponent
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class OperatorFeedbackLoopRoutingModule { }
