import assert from 'node:assert/strict';
import test from 'node:test';
import { FileStatus } from '../src/status.ts';

const path = 'Notes/Test.md';

test('green survives initial open, autosave and duplicate open events', () => {
  const status = new FileStatus(null, null);
  status.create(path);
  assert.equal(status.get(path), 'new-unopened');
  status.open(path);
  assert.equal(status.get(path), 'new-opened');
  assert.equal(status.modify(path), false);
  assert.equal(status.open(path), false);
  status.open('Other.md');
  status.open(path);
  assert.equal(status.get(path), undefined);
});

test('creation event can arrive while the new file is already active', () => {
  const status = new FileStatus(null, path);
  status.create(path);
  assert.equal(status.get(path), 'new-opened');
  status.open(null);
  status.open(path);
  assert.equal(status.get(path), undefined);
});

test('editing an active existing file marks it until returning to it', () => {
  const status = new FileStatus(null, path);
  assert.equal(status.modify(path), true);
  assert.equal(status.get(path), 'updated');
  assert.equal(status.open(path), false);
  status.open(null);
  status.open(path);
  assert.equal(status.get(path), undefined);
  status.modify(path);
  assert.equal(status.get(path), 'updated');
});

test('marks survive persistence and restoring the active tab', () => {
  const status = new FileStatus(null, path);
  status.modify(path);
  status.create('New.md');
  const restored = new FileStatus(JSON.parse(JSON.stringify(status.entries())), path);
  assert.equal(restored.get(path), 'updated');
  assert.equal(restored.get('New.md'), 'new-unopened');
  restored.open('New.md');
  restored.open(path);
  assert.equal(restored.get(path), undefined);
});

test('moving folders preserves marks and deleting them removes descendant marks only', () => {
  const status = new FileStatus(null, path);
  status.modify(path);
  status.create('Notes-other/New.md');
  status.rename('Notes', 'Archive', true);
  assert.equal(status.get(path), undefined);
  assert.equal(status.open('Archive/Test.md'), false);
  assert.equal(status.get('Archive/Test.md'), 'updated');
  status.delete('Archive', true);
  assert.deepEqual(status.entries(), [['Notes-other/New.md', 'new-unopened']]);
});
