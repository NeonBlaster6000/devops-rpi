import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, finalize, tap } from 'rxjs';
import { NewScore, ScoreEntry } from '../models/score-entry';

@Injectable({
  providedIn: 'root',
})
export class Leaderboard {
  private readonly http = inject(HttpClient);
  private readonly _scores = signal<ScoreEntry[]>([]);
  private readonly _loading = signal(false);
  private readonly _submitting = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly scores = this._scores.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly submitting = this._submitting.asReadonly();
  readonly error = this._error.asReadonly();

  constructor() {
    this.load();
  }

  load(): void {
    this._loading.set(true);
    this._error.set(null);
    this.http.get<ScoreEntry[]>('api/scores').subscribe({
      next: scores => {
        this._scores.set(scores);
        this._loading.set(false);
      },
      error: () => {
        this._error.set('Could not load leaderboard');
        this._loading.set(false);
      },
    });
  }

  submit(payload: NewScore): Observable<ScoreEntry> {
    this._submitting.set(true);
    this._error.set(null);
    return this.http.post<ScoreEntry>('api/scores', payload).pipe(
      tap(() => this.load()),
      finalize(() => this._submitting.set(false)),
    );
  }
}
