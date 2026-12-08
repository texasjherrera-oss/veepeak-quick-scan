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
import {voltageState} from '../dist/signals.js';
test('distinguish unsupported, missing and invalid replies',()=>{
 for(const [cmd,raw,state] of [['0142','41 42 37 B4','measured'],['ATRV','12.6V','measured'],['ATRV','?','unsupported'],['0142','7F 01 12','unsupported'],['0142','NO DATA','unavailable'],['0142','BUS ERROR','failed']])assert.equal(voltageState(cmd,raw),state);
});
