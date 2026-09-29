import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTypeScript } from './helpers/load-typescript.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = await loadTypeScript('src/repositories/documentRepository.ts', { root, aliasRoot: path.join(root, 'src'), stubs: { '@prisma/client': { DocumentStatus: {}, ExportRunStatus: {}, ExtractionJobStatus: {}, ExtractionVersionSource: {}, ExtractionVersionStatus: {} } } });

test('job claim uses queued status predicate and increments attempts', async () => {
  const calls=[]; const db={extractionJob:{updateMany:async args=>{calls.push(args);return {count:1};}}};
  const result = await mod.markJobRunning(db, 'job-1');
  assert.equal(result.count, 1);
  assert.equal(calls[0].where.id, 'job-1'); assert.equal(calls[0].where.status, 'QUEUED');
  assert.equal(calls[0].data.status, 'RUNNING');
  assert.equal(calls[0].data.attempts.increment, 1);
  assert.equal(typeof calls[0].data.startedAt.getTime, 'function');
});

test('claim refusal is observable as zero count for a competing worker', async () => {
  const calls=[]; const db={extractionJob:{updateMany:async args=>{calls.push(args);return {count:0};}}};
  const result = await mod.markJobRunning(db, 'job-2');
  assert.equal(result.count, 0);
  assert.equal(calls[0].where.id, 'job-2'); assert.equal(calls[0].where.status, 'QUEUED');
});



test('database error propagates without fabricating a successful claim',async()=>{
 const error=new Error('claim unavailable');let calls=0;
 const db={extractionJob:{updateMany:async()=>{calls++;throw error;}}};
 await assert.rejects(mod.markJobRunning(db,'job-1'),e=>e===error);assert.equal(calls,1);
});
