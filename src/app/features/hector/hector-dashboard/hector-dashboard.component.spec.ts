import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HectorDashboardComponent } from './hector-dashboard.component';

describe('HectorDashboardComponent', () => {
  let component: HectorDashboardComponent;
  let fixture: ComponentFixture<HectorDashboardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [HectorDashboardComponent]
    });
    fixture = TestBed.createComponent(HectorDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
