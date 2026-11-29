import { TestBed } from '@angular/core/testing';
import { Tetris } from './tetris';

describe('Tetris', () => {
  let service: Tetris;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Tetris);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
