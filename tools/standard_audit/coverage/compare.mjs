// Match the emitted answers exactly, then replay Rust's own derivation against
// the original assignment. Emit the actual traces for a separate Lean replay.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [root, output] = process.argv.slice(2);
const {loadKitWasm} = await import(pathToFileURL(resolve(root, 'src/kit_check.mjs')));
const bytes = readFileSync(resolve(root, 'web/wasm/kit_check.wasm'));
const kit = await loadKitWasm(bytes);
const traces = [];
const seen = new Set();
const counts = {isolated:0, all:0, empty:0, invalid:0};
const shapes = new Map();
const rays = {'left open':0, 'left closed':0, 'right open':0, 'right closed':0};
for (const line of readFileSync(0,'utf8').trimEnd().split('\n')) {
  const [label,lhs,op,rhs,outcome,...fields] = line.split('\t');
  const original = [lhs,op,rhs];
  const statement = original.join('');
  assert(!seen.has(statement), 'duplicate ' + statement);
  seen.add(statement);
  const shape = [label,op,lhs.includes('x')?'left':'right'].join(' ');
  shapes.set(shape, (shapes.get(shape) ?? 0) + 1);
  assert(Object.hasOwn(counts,outcome), 'unexpected outcome for ' + line);
  counts[outcome] += 1;
  const result = kit.solveLinear(statement);
  if (outcome === 'invalid') {
    assert.equal(label, 'x/p');
    assert(statement.includes('x/(0)'));
    assert.equal(result.ok, false, statement);
    assert.equal(result.status, 'invalid', statement);
    assert.equal(result.error, 'division by zero', statement);
    continue;
  }
  assert.equal(result.ok, true, statement + ' ' + result.error);
  const d = result.derivation;
  assert.deepEqual(d.input, original, statement);
  assert.equal(d.variable, 'x', statement);
  assert.equal(d.outcome, outcome, statement);
  if (outcome === 'isolated') {
    const [sign,bound,...ray] = fields;
    const value = {
      left:{x:'1'}, op:({'<=':'≤','>=':'≥'})[sign] ?? sign,
      right:bound === '0' ? {} : {'':bound}
    };
    assert.deepEqual(d.answer, {kind:'comparison',value}, statement);
    assert.equal(ray.length, op === '=' ? 0 : 3, statement);
    assert.deepEqual(d.shade, ray.length ? ray : null, statement);
    if (ray.length) rays[ray.slice(1).join(' ')] += 1;
  } else {
    const pieces = outcome === 'all' ? [{low:null,low_in:false,high:null,high_in:false}] : [];
    assert.deepEqual(d.answer, {kind:'region',value:{letter:'x',pieces}}, statement);
    assert.deepEqual(d.steps, [], statement);
    assert.equal(d.shade, null, statement);
  }
  assert.equal(kit.verifyLinear(statement,d).ok, true, statement);
  traces.push(JSON.stringify({original,derivation:d,expected:outcome}));
}
assert.equal(seen.size, 9720);
assert.equal(shapes.size, 56);
for (const [key,n] of shapes) assert.equal(n, key.split(' ')[1] === '=' ? 729 : 81, key);
assert.deepEqual(counts, {isolated:8928,all:96,empty:624,invalid:72});
assert.deepEqual(rays, {'left open':936,'left closed':936,'right open':936,'right closed':936});
assert.equal(traces.length, 9648);
writeFileSync(output,traces.join('\n')+'\n');
console.log('Rust/Wasm SHA-256', createHash('sha256').update(bytes).digest('hex'));
console.log('Matched',seen.size,'distinct statements across',shapes.size,'form/sign/side combinations');
console.log('Outcomes',JSON.stringify(counts));
console.log('Rays',JSON.stringify(rays));
console.log('Rust replay accepted',traces.length,'derivations');
