
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { StoreImageHeatmapComponent } from './store-image-heatmap.component';

const routes: Routes = [
  {
    path: '',
    component: StoreImageHeatmapComponent
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class StoreImageHeatmapRoutingModule {}
