import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  NODE_HEIGHT,
  NODE_WIDTH,
  WORKFLOW_EDGES,
  WORKFLOW_NODES,
  clampNodePosition,
  computeBezierEdgePath,
  createInitialNodePositions,
  getEdgeVisualState,
} from './n8nWorkflow.ts';

test('WORKFLOW_NODES and WORKFLOW_EDGES form a valid connected n8n DAG from trigger to agent5', () => {
  const nodeIds = new Set(WORKFLOW_NODES.map((n) => n.id));
  assert.equal(nodeIds.size, 6);
  assert.ok(nodeIds.has('trigger'));
  assert.ok(nodeIds.has('agent5'));

  for (const edge of WORKFLOW_EDGES) {
    assert.ok(nodeIds.has(edge.from), `Unknown edge source: ${edge.from}`);
    assert.ok(nodeIds.has(edge.to), `Unknown edge target: ${edge.to}`);
    assert.notEqual(edge.from, edge.to);
  }
});

test('computeBezierEdgePath attaches output right-center to input left-center', () => {
  const positions = createInitialNodePositions();
  const geom = computeBezierEdgePath(positions.trigger, positions.agent1);
  assert.equal(geom.x1, positions.trigger.x + NODE_WIDTH);
  assert.equal(geom.y1, positions.trigger.y + NODE_HEIGHT / 2);
  assert.equal(geom.x2, positions.agent1.x);
  assert.equal(geom.y2, positions.agent1.y + NODE_HEIGHT / 2);
  assert.ok(geom.path.startsWith(`M ${geom.x1} ${geom.y1} C `));

  const dipped = computeBezierEdgePath(positions.agent3, positions.agent5, NODE_WIDTH, NODE_HEIGHT, 68);
  const straight = computeBezierEdgePath(positions.agent3, positions.agent5, NODE_WIDTH, NODE_HEIGHT, 0);
  assert.equal(dipped.midY, straight.midY + 51);
});

test('clampNodePosition keeps dragged nodes safely inside canvas bounds', () => {
  const topLeft = clampNodePosition(-50, -30);
  assert.deepEqual(topLeft, { x: 12, y: 12 });

  const bottomRight = clampNodePosition(CANVAS_WIDTH + 500, CANVAS_HEIGHT + 500);
  assert.deepEqual(bottomRight, {
    x: CANVAS_WIDTH - NODE_WIDTH - 12,
    y: CANVAS_HEIGHT - NODE_HEIGHT - 12,
  });
});

test('getEdgeVisualState derives active, completed, skipped, and error transitions', () => {
  assert.equal(getEdgeVisualState('completed', 'running'), 'active');
  assert.equal(getEdgeVisualState('running', 'idle'), 'active');
  assert.equal(getEdgeVisualState('completed', 'completed'), 'completed');
  assert.equal(getEdgeVisualState('completed', 'skipped'), 'skipped');
  assert.equal(getEdgeVisualState('error', 'idle'), 'error');
  assert.equal(getEdgeVisualState('idle', 'idle'), 'idle');
});
