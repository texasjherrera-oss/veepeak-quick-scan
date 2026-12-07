import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFreeze} from '../dist/freeze.js';

test('only a positive frame-zero zero code establishes an empty frame',async()=>{
 for(const response of ['NO DATA','7F0212','4202010000','42020000','4202000000\r4202000301','']){
  assert.deepEqual(await readFreeze(async()=>response),{state:'unavailable'});
 }
 assert.deepEqual(await readFreeze(async()=> '02 02 00\r42 02 00 00 00>'),{state:'empty'});
});
test('snapshot decodes the fault and supported readings, preserving zero and missing fields',async()=>{
 const replies={'020200':'4202000301','020400':'420400FF','020500':'42050082','020C00':'420C000FA0','020D00':'420D0000','021100':'NO DATA'};
 assert.deepEqual(await readFreeze(async cmd=>replies[cmd]),{state:'saved',code:'P0301',values:{load:100,c:90,rpm:1000,kph:0,throttle:null}});
});
test('a mid-frame disconnect propagates without returning a partial snapshot',async()=>{
 await assert.rejects(readFreeze(async cmd=>{if(cmd==='020200')return '4202000301';throw Error('disconnected')}),/disconnected/);
});
