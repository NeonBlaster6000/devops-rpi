import { Component, inject, linkedSignal, signal } from '@angular/core';
import { Tetris } from '../../services/tetris';
import { Leaderboard } from '../../services/leaderboard';

@Component({
  selector: 'app-board',
  imports: [],
  templateUrl: './board.html',
  styleUrl: './board.css',
})
export class Board {
  readonly game = inject(Tetris);
  readonly leaderboard = inject(Leaderboard);

  readonly playerName = signal('');
  readonly submitted = linkedSignal({
    source: () => this.game.status(),
    computation: () => false,
  });
  readonly submitError = linkedSignal<string, string | null>({
    source: () => this.game.status(),
    computation: () => null,
  });

  onNameInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.playerName.set(input.value);
  }

  submitScore(event: Event): void {
    event.preventDefault();
    const name = this.playerName().trim();
    if (!name || this.leaderboard.submitting() || this.submitted()) return;

    this.submitError.set(null);
    this.leaderboard
      .submit({
        player_name: name,
        score: this.game.score(),
        lines: this.game.lines(),
        level: this.game.level(),
      })
      .subscribe({
        next: () => this.submitted.set(true),
        error: () => this.submitError.set('Failed to save score'),
      });
  }
}
