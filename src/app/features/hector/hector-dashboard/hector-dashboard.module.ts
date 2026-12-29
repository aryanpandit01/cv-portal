import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';

import { CardModule } from 'primeng/card';
import { ChartModule } from 'primeng/chart';
import { CheckboxModule } from 'primeng/checkbox';
import { DropdownModule } from 'primeng/dropdown';
import { TableModule } from 'primeng/table';
import { TabViewModule } from 'primeng/tabview';
import { TagModule } from 'primeng/tag';

import { HectorDashboardComponent } from './hector-dashboard.component';
import { HectorDashboardRoutingModule } from './hector-dashboard-routing.module';
import { CalendarModule } from 'primeng/calendar';

import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';

import { DialogModule } from 'primeng/dialog';

@NgModule({
  declarations: [HectorDashboardComponent],
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    ChartModule,
    CheckboxModule,
    DropdownModule,
    TableModule,
    TabViewModule,
    TagModule,
    CalendarModule,
    ChartModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    HectorDashboardRoutingModule
  ],
})
export class HectorDashboardModule {}
