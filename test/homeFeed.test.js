import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeFeed, homeNewsStatus } from '../src/utils/homeFeed.js';

test('only official stages count as confirmed', () => {
  assert.equal(homeNewsStatus({transferContexts:[{stage:'OFFICIAL'}]}).type,'official');
  assert.equal(homeNewsStatus({transferContexts:[{stage:'HERE_WE_GO'}]}).type,'rumor');
  assert.equal(homeNewsStatus({transferContexts:[{stage:'OFFICIAL'},{stage:'INTEREST'}]}).type,'general');
  assert.equal(homeNewsStatus({newsType:'GENERAL_NEWS',transferPreview:{stage:'OFFICIAL'}}).type,'general');
  assert.equal(homeNewsStatus({}).type,'general');
});

test('feed sorts recent posts, deduplicates and filters without mutating input', () => {
  const posts = [{postId:1,postCreatedAt:'2026-01-01',transferPreview:{stage:'OFFICIAL'}},{postId:2,postCreatedAt:'2026-01-03',transferPreview:{stage:'INTEREST'}},{postId:2,postCreatedAt:'2026-01-02',transferPreview:{stage:'INTEREST'}}];
  assert.deepEqual(homeFeed(posts).map(p=>p.postId),[2,1]);
  assert.deepEqual(homeFeed(posts,'official').map(p=>p.postId),[1]);
  assert.deepEqual(homeFeed(posts,'rumor').map(p=>p.postId),[2]);
  assert.equal(posts[0].postId,1);
});
