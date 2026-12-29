import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { OperatorFeedbackLoopRoutingModule } from './operator-feedback-loop-routing.module';
import { OperatorFeedbackLoopComponent } from './operator-feedback-loop.component';

import { MessageService, ConfirmationService } from 'primeng/api';

import { TabViewModule } from 'primeng/tabview';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { ProgressBarModule } from 'primeng/progressbar';
import { DividerModule } from 'primeng/divider';
import { CalendarModule } from 'primeng/calendar';
import { InputTextModule } from 'primeng/inputtext';
import { CheckboxModule } from 'primeng/checkbox';
import { DropdownModule } from 'primeng/dropdown';
import { InputNumberModule } from 'primeng/inputnumber';
import { DialogModule } from 'primeng/dialog';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TooltipModule } from 'primeng/tooltip';

@NgModule({
  declarations: [OperatorFeedbackLoopComponent],
  imports: [
    CommonModule,
    FormsModule,
    OperatorFeedbackLoopRoutingModule,

    TabViewModule,
    TableModule,
    TagModule,
    ButtonModule,
    ProgressBarModule,
    DividerModule,
    CalendarModule,
    InputTextModule,
    CheckboxModule,
    DropdownModule,
    InputNumberModule,
    DialogModule,
    InputTextareaModule,
    ToastModule,
    ConfirmDialogModule,
    TooltipModule
  ],
  providers: [
    MessageService,
    ConfirmationService
  ]
})
export class OperatorFeedbackLoopModule {}
