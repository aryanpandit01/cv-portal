import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CameraDiagnosticsComponent } from './camera-diagnostics.component';

describe('CameraDiagnosticsComponent', () => {
  let component: CameraDiagnosticsComponent;
  let fixture: ComponentFixture<CameraDiagnosticsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CameraDiagnosticsComponent]
    });
    fixture = TestBed.createComponent(CameraDiagnosticsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
