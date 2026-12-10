// Builds the Phaser game. The 1920x1080 world is scaled to fit any landscape
// screen (FIT + centred), so every player sees the identical battlefield.

import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from '@shared';
import { BattleScene } from './BattleScene';

export function createGame(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    backgroundColor: '#0a0f1f',
    banner: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, powerPreference: 'high-performance' },
    fps: { target: 60, min: 20 },
    input: { activePointers: 2 },
    scene: [BattleScene],
  });
}
