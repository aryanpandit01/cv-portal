import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DriftDetectionAndShadowModeComponent } from './drift-detection-and-shadow-mode.component';

describe('DriftDetectionAndShadowModeComponent', () => {
  let component: DriftDetectionAndShadowModeComponent;
  let fixture: ComponentFixture<DriftDetectionAndShadowModeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [DriftDetectionAndShadowModeComponent]
    });
    fixture = TestBed.createComponent(DriftDetectionAndShadowModeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
