import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { ButtonModule } from 'primeng/button';
import { TabViewModule } from 'primeng/tabview';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { DropdownModule } from 'primeng/dropdown';
import { ProgressBarModule } from 'primeng/progressbar';
import { TooltipModule } from 'primeng/tooltip';

import {
  ConfirmationService,
  MessageService
} from 'primeng/api';

import { ModelVersioningRollbackComponent } from './model-versioning-rollback.component';
import { ModelVersioningRollbackRoutingModule } from './model-versioning-rollback-routing.module';

@NgModule({
  declarations: [
    ModelVersioningRollbackComponent
  ],
  imports: [
    CommonModule,
    FormsModule,

    ButtonModule,
    TabViewModule,
    TableModule,
    TagModule,
    ToastModule,
    ConfirmDialogModule,
    DialogModule,
    InputTextModule,
    DropdownModule,
    ProgressBarModule,
    TooltipModule,

    ModelVersioningRollbackRoutingModule
  ],
  providers: [
    ConfirmationService,
    MessageService
  ]
})
export class ModelVersioningRollbackModule {}
