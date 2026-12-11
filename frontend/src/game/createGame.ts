// Builds the Phaser game. The canvas always fills its container (RESIZE);
// BattleScene zooms the camera so the whole 1920x1080 world is visible and
// fills any extra width/height with scenery, so there are no black bars.

import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from '@shared';
import { BattleScene } from './BattleScene';

export function createGame(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: parent.clientWidth || WORLD_WIDTH,
    height: parent.clientHeight || WORLD_HEIGHT,
    backgroundColor: '#0a0f1f',
    banner: false,
    scale: { mode: Phaser.Scale.RESIZE },
    render: { antialias: true, powerPreference: 'high-performance' },
    fps: { target: 60, min: 20 },
    input: { activePointers: 2 },
    scene: [BattleScene],
  });
}
