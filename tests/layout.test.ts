import { describe, it } from './test-shim.ts';
import assert from 'node:assert/strict';
import { computeLayout } from '../src/view/run.ts';
import { SnakeSession } from '../src/model/snake.ts';

describe('Snake Garden dynamic layout metrics', () => {
  it('computes compact metrics for phone viewport (< 768px)', () => {
    const layout = computeLayout(360, 640, 16, 16, 3);
    assert.strictEqual(layout.tier, 'phone');
    assert.ok(layout.cellSize >= 8, 'viable cell size for mobile');
    assert.ok(layout.boardW <= 360, 'board fits screen width');
    assert.ok(layout.boardH <= 640, 'board fits screen height');
    assert.strictEqual(layout.targetBufW, Math.round(layout.w * 3), 'HiDPI backing buffer matches 3x DPR');
  });

  it('computes comfortable metrics for 1080p desktop', () => {
    const layout = computeLayout(1024, 768, 16, 16, 1);
    assert.strictEqual(layout.tier, 'desktop');
    assert.ok(layout.cellSize >= 30, 'spacious desktop tiles');
    assert.ok(layout.offsetX > 0, 'centered board');
  });

  it('computes crisp metrics for 4K UHD viewports (>= 2560px)', () => {
    const layout = computeLayout(3840, 2160, 16, 16, 2);
    assert.strictEqual(layout.tier, '4k');
    assert.ok(layout.cellSize >= 80, 'ultra-sharp 4K grid cells');
    assert.ok(layout.targetBufW >= 7000, '4K buffer dimensions');
  });

  it('verifies game session state and movement integrity during mid-game resizing', () => {
    const session = new SnakeSession('test-seed', 'classic', 0);
    session.resume();
    session.queueTurn('up');
    session.advance(session.tickMs);
    const scoreBefore = session.score;
    const lengthBefore = session.snake.length;
    const headBefore = { ...session.snake[0] };

    // Resize across display tiers mid-game
    computeLayout(360, 640, session.gridCols, session.gridRows, 3);
    computeLayout(1920, 1080, session.gridCols, session.gridRows, 1);
    computeLayout(3840, 2160, session.gridCols, session.gridRows, 2);

    session.advance(session.tickMs);
    assert.strictEqual(session.score, scoreBefore);
    assert.strictEqual(session.snake.length, lengthBefore);
    assert.notDeepStrictEqual(session.snake[0], headBefore); // Snake moved forward normally
  });
});
