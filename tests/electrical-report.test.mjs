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

import {compareVoltageMeans} from '../dist/electrical-report.js';
test('voltage comparisons use same-session source means and preserve missing values',()=>{
 const base={session:1,rows:[{moduleV:13},{moduleV:14}]},load={session:1,rows:[{moduleV:13,adapterV:12},{moduleV:null}]};
 assert.equal(compareVoltageMeans(load,base,'moduleV'),-0.5);
 assert.equal(compareVoltageMeans(load,base,'adapterV'),null);
 assert.equal(compareVoltageMeans({...load,session:2},base,'moduleV'),null);
 assert.equal(compareVoltageMeans(base,base,'moduleV'),0);
});

import {voltageSampleQuality} from '../dist/electrical-report.js';
test('sample quality preserves missing and untimed readings and receipt gaps',()=>{
 const q=voltageSampleQuality([{moduleV:12,moduleVAt:'2026-12-09T00:00:00Z'},{moduleV:null},{moduleV:10,moduleVAt:'2026-12-09T00:00:03Z'},{moduleV:14}], 'moduleV');
 assert.equal(q.min,10);assert.equal(q.spread,4);assert.equal(q.missing,1);assert.equal(q.untimed,1);assert.equal(q.maxGapMs,3000);assert.equal(q.minAt,'2026-12-09T00:00:03.000Z');
 assert.equal(voltageSampleQuality([], 'adapterV').min,null);
});
