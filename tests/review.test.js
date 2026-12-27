import test from 'node:test';
import assert from 'node:assert/strict';
import { createReviewTracker } from '../frontend/animations/reviewProgress.js';
test('manual Next completes each animation only after the final step, independently per quest', () => {
  const first = createReviewTracker(4);
  first.visit(1); first.visit(2);
  assert.equal(first.isComplete(2),false);
  first.visit(3);
  assert.equal(first.isComplete(3),true);
  const second = createReviewTracker(5);
  assert.equal(second.isComplete(4),false);
  for(let i=1;i<5;i++) second.visit(i);
  assert.equal(second.isComplete(4),true);
});
