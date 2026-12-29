import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { CameraDiagnosticsRoutingModule } from './camera-diagnostics-routing.module';
import { CameraDiagnosticsComponent } from './camera-diagnostics.component';

import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { DropdownModule } from 'primeng/dropdown';
import { InputNumberModule } from 'primeng/inputnumber';
import { CheckboxModule } from 'primeng/checkbox';
import { TagModule } from 'primeng/tag';
import { TabViewModule } from 'primeng/tabview';
import { FileUploadModule } from 'primeng/fileupload';
import { DividerModule } from 'primeng/divider';


@NgModule({
  declarations: [
    CameraDiagnosticsComponent
  ],

  imports: [
    CommonModule,
    FormsModule,

    CameraDiagnosticsRoutingModule,

    CardModule,
    ButtonModule,
    DropdownModule,
    InputNumberModule,
    CheckboxModule,
    TagModule,
    TabViewModule,
    FileUploadModule,
    DividerModule
  ]
})
export class CameraDiagnosticsModule {}
