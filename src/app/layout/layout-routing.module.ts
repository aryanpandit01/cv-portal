import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LayoutComponent } from './layout.component';

const routes: Routes = [

  {
    path: '',
    component: LayoutComponent,

    children: [
      {
        path: 'hector-dashboard',
        loadChildren: () =>
          import('../features/hector/hector-dashboard/hector-dashboard.module')
            .then(m => m.HectorDashboardModule)
      },
      {
        path: 'camera-diagnostics',
        loadChildren: () =>
          import('../features/hector/camera-diagnostics/camera-diagnostics.module')
            .then(m => m.CameraDiagnosticsModule)
      },

      {
        path: 'model-versioning-rollback',
        loadChildren: () =>
          import('../features/model-versioning-rollback/model-versioning-rollback.module')
            .then(m => m.ModelVersioningRollbackModule)
      },

      {
        path: 'operator-feedback-loop',
        loadChildren: () =>
          import('../features/operator-feedback-loop/operator-feedback-loop.module')
            .then(m => m.OperatorFeedbackLoopModule)
      },

      {
        path: 'store-image-heatmap',
        loadChildren: () =>
          import('../features/store-image-heatmap/store-image-heatmap.module')
            .then(m => m.StoreImageHeatmapModule)
      },

      {
        path: 'drift-detection-and-shadow-mode',
        loadChildren: () =>
          import('../features/drift-detection-and-shadow-mode/drift-detection-and-shadow-mode.module')
            .then(m => m.DriftDetectionAndShadowModeModule)
      }

    ]

  }

];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class LayoutRoutingModule { }
