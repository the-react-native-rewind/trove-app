import assert from 'node:assert/strict';
import { test } from 'node:test';

import { importancePlace, peersForPlacement } from './importance';
import { rankForImportance } from './rank';

const peers = [
  { rank: 'a3', title: 'Top' },
  { rank: 'a1', title: 'Bottom' },
  { rank: 'a2', title: 'Middle' },
];

test('the ends of the slider name one neighbour each', () => {
  assert.deepEqual(importancePlace(1, peers), { position: 1, length: 4, above: null, below: 'Top' });
  assert.deepEqual(importancePlace(0, peers), { position: 4, length: 4, above: 'Bottom', below: null });
});

test('in between, the neighbours are the actions either side of the gap', () => {
  const place = importancePlace(0.5, peers);
  assert.equal(place.position, 3);
  assert.equal(place.above, 'Middle');
  assert.equal(place.below, 'Bottom');
});

test('the named gap is the one the rank lands in', () => {
  for (const importance of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
    const place = importancePlace(importance, peers);
    const rank = rankForImportance(
      peers.map((peer) => peer.rank),
      importance,
    );
    const ordered = [...peers.map((peer) => ({ ...peer })), { rank, title: 'New' }].sort((a, b) =>
      a.rank < b.rank ? 1 : -1,
    );
    const at = ordered.findIndex((peer) => peer.title === 'New');
    assert.equal(at + 1, place.position);
    assert.equal(ordered[at - 1]?.title ?? null, place.above);
    assert.equal(ordered[at + 1]?.title ?? null, place.below);
  }
});

test('an empty list puts it first, with no neighbours', () => {
  assert.deepEqual(importancePlace(0.3, []), { position: 1, length: 1, above: null, below: null });
});

test('done work and other projects are left out', () => {
  const tasks = [
    { status: 'todo', rank: 'a1', title: 'Open', project_id: 'p' },
    { status: 'done', rank: 'a2', title: 'Done', project_id: 'p' },
    { status: 'todo', rank: 'a3', title: 'Elsewhere', project_id: 'q' },
  ];
  assert.deepEqual(peersForPlacement(tasks, 'p'), [{ rank: 'a1', title: 'Open' }]);
  assert.equal(peersForPlacement(tasks, null).length, 2);
});
