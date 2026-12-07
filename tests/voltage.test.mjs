import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeSignal} from '../dist/signals.js';
test('decode each voltage source independently',()=>{
 assert.equal(decodeSignal('0142','41 42 37 B4'),14.26);
 assert.equal(decodeSignal('ATRV','12.6V'),12.6);
 for(const cmd of ['0142','ATRV'])assert.equal(decodeSignal(cmd,'NO DATA'),null);
 assert.equal(decodeSignal('0142','414237B4\r41423000'),null);
 assert.equal(decodeSignal('ATRV','14.7V ERROR'),null);
});
