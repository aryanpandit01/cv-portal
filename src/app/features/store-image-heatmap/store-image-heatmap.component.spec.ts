import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StoreImageHeatmapComponent } from './store-image-heatmap.component';

describe('StoreImageHeatmapComponent', () => {
  let component: StoreImageHeatmapComponent;
  let fixture: ComponentFixture<StoreImageHeatmapComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [StoreImageHeatmapComponent]
    });
    fixture = TestBed.createComponent(StoreImageHeatmapComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
