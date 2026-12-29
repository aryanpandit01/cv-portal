import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ModelVersioningRollbackComponent } from './model-versioning-rollback.component';

describe('ModelVersioningRollbackComponent', () => {
  let component: ModelVersioningRollbackComponent;
  let fixture: ComponentFixture<ModelVersioningRollbackComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ModelVersioningRollbackComponent]
    });
    fixture = TestBed.createComponent(ModelVersioningRollbackComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
