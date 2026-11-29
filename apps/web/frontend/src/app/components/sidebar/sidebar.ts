import { Component, inject, input } from '@angular/core';
import { Tetris } from '../../services/tetris';
import { Leaderboard } from '../../services/leaderboard';
import { ServerInfo } from '../../models/server-info';

@Component({
  selector: 'app-sidebar',
  imports: [],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar {
  readonly game = inject(Tetris);
  readonly leaderboard = inject(Leaderboard);
  readonly serverInfo = input<ServerInfo | null>(null);
}
