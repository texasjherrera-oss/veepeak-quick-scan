import test from 'node:test';
import assert from 'node:assert/strict';
import {phaseRuns,phaseStats} from '../dist/electrical-report.js';
test('split repeated phases and sessions',()=>{
 const rows=['baseline','load','baseline','baseline'].map((phase,i)=>({phase,session:i===3?2:1,moduleV:13}));
 assert.deepEqual(phaseRuns(rows).map(run=>run.rows.length),[1,1,1,1]);
});
test('time span uses valid voltage timestamps; difference requires a paired cycle',()=>{
 const stats=phaseStats([{rpm:0,moduleV:13.4,adapterV:12.9,moduleVAt:'2026-12-07T00:00:01Z',adapterVAt:'2026-12-07T00:00:02Z'},
 {rpm:703,moduleV:14,moduleVAt:'2026-12-07T00:00:05Z',adapterV:null}]);
 assert.deepEqual(stats,{first:'2026-12-07T00:00:01.000Z',last:'2026-12-07T00:00:05.000Z',rpm:[0,703],pairs:1,delta:0.5});
 assert.equal(phaseStats([{moduleV:13}]).delta,null);
});
