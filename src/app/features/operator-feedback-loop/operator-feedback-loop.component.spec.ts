import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OperatorFeedbackLoopComponent } from './operator-feedback-loop.component';

describe('OperatorFeedbackLoopComponent', () => {
  let component: OperatorFeedbackLoopComponent;
  let fixture: ComponentFixture<OperatorFeedbackLoopComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [OperatorFeedbackLoopComponent]
    });
    fixture = TestBed.createComponent(OperatorFeedbackLoopComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
