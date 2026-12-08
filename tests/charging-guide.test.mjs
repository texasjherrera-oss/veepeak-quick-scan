import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnose} from '../dist/diagnostics.js';
test('low and high system voltage have distinct bilingual follow-up checks',()=>{
 for(const lang of ['en','es']){
  const guides=['P0562','P0563'].map(code=>diagnose({code},lang));
  for(const g of guides){assert.equal(g.supported,true);assert.equal(g.steps.length,3);assert.ok(g.resources.length)}
  assert.notEqual(guides[0].steps[2].action,guides[1].steps[2].action);
 }
});
