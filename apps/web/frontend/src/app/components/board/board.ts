import { Component, inject } from '@angular/core';
import { Tetris } from '../../services/tetris';

@Component({
  imports: [],
  selector: 'app-board',
  styleUrl: './board.css',
  templateUrl: './board.html',
})
export class Board {
  readonly game = inject(Tetris)
}
