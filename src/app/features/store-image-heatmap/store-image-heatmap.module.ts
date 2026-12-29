
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';

import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { DropdownModule } from 'primeng/dropdown';
import { CalendarModule } from 'primeng/calendar';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';

import { StoreImageHeatmapComponent } from './store-image-heatmap.component';
import { StoreImageHeatmapRoutingModule } from './store-image-heatmap-routing.module';

import { MessageService } from 'primeng/api';

@NgModule({
  declarations: [
    StoreImageHeatmapComponent
  ],
  imports: [
    CommonModule,
    FormsModule,
    HttpClientModule,

    CardModule,
    ButtonModule,
    InputTextModule,
    InputTextareaModule,
    DropdownModule,
    CalendarModule,
    TableModule,
    TagModule,
    DialogModule,
    ToastModule,
    TooltipModule,

    StoreImageHeatmapRoutingModule
  ],
  providers: [MessageService],
  exports: [
    StoreImageHeatmapComponent
  ]
})
export class StoreImageHeatmapModule {}
