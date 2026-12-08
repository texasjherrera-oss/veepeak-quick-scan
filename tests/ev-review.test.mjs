import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeCells} from '../dist/ev-review.js';
test('offline spread in mV, equal cells and invalid inputs',()=>{
 assert.deepEqual(summarizeCells('3.781,3.776,3.790,3.785'),{count:4,low:3.776,high:3.79,spread:14});
 assert.equal(summarizeCells('3.5\n3.5').spread,0);
 for(const s of ['', '3.8', 'NaN 3.8','-3 3','400 390'])assert.equal(summarizeCells(s),null);
});
