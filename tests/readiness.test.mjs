import test from 'node:test';
import assert from 'node:assert/strict';
import {readiness} from '../dist/readiness.js';
test('spark ignition support and completion flags are independent',()=>{
 const [r]=readiness('0101\r41 01 81 17 25 04\r>');
 assert.equal(r.mil,true);assert.equal(r.count,1);
 assert.deepEqual(r.monitors.slice(0,6).map(m=>m.state),['incomplete','complete','complete','complete','unsupported','incomplete']);
});
test('diesel mapping and multiple reporting controllers',()=>{
 const reports=readiness('4101000F4040\r410100070000');
 assert.equal(reports.length,2);assert.equal(reports[0].monitors.find(m=>m.name.startsWith('Particulate')).state,'incomplete');
});
test('missing and truncated reports cannot mark monitors ready',()=>{
 for(const raw of ['','NO DATA','410100FF','410100070000\r?'])assert.equal(readiness(raw),null);
});
