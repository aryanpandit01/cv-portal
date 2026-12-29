import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { SideNavbarRoutingModule } from './side-navbar-routing.module';
import { SideNavbarComponent } from './side-navbar.component';


@NgModule({
  declarations: [SideNavbarComponent],
  imports: [
    CommonModule,
    SideNavbarRoutingModule
  ],
  exports: [SideNavbarComponent]
})
export class SideNavbarModule { }
