import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Tetris } from './services/tetris';
import { Board } from './components/board/board';
import { Sidebar } from './components/sidebar/sidebar';
import { ServerInfo } from './models/server-info';

@Component({
  selector: 'app-root',
  imports: [Board, Sidebar],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(window:keydown)': 'onKeyDown($event)',
  },
})
export class App {
  private readonly game = inject(Tetris);
  private readonly http = inject(HttpClient);
  readonly serverInfo = signal<ServerInfo | null>(null);

  constructor() {
    this.http.get<ServerInfo>('api/info').subscribe({
      next: info => this.serverInfo.set(info),
      error: () => this.serverInfo.set(null),
    });
  }

  onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    const key = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowdown', 'arrowup', ' '].includes(key)) {
      event.preventDefault();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }

    switch (key) {
      case 'arrowleft':
      case 'a':
        this.game.move(-1);
        break;
      case 'arrowright':
      case 'd':
        this.game.move(1);
        break;
      case 'arrowdown':
      case 's':
        this.game.stepDown();
        break;
      case 'arrowup':
      case 'w':
        this.game.rotate();
        break;
      case ' ':
        this.game.hardDrop();
        break;
      case 'p':
        this.game.togglePause();
        break;
    }
  }
}
