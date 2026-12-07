import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source = await readFile(new URL('../dist/codes.js',import.meta.url));
const {parseCodes,scanCodes} = await import('data:text/javascript;base64,' + source.toString('base64'));

test('decodes CAN counted and legacy uncounted results; empty needs a valid reply',()=>{
  assert.deepEqual(parseCodes('03\rSEARCHING...\r43 02 03 01 01 71\r>','03'),['P0301','P0171']);
  assert.deepEqual(parseCodes('47010171','07'),['P0171']);
  assert.deepEqual(parseCodes('4A 04 52 34 92 34 D2 34 0A 1F','0A'),['C1234','B1234','U1234','P0A1F']);
  assert.deepEqual(parseCodes('43 03 01 01 71 00 00','03'),['P0301','P0171']);
  assert.deepEqual(parseCodes('43 00 00 00 00 00 00','03'),[]);
  assert.deepEqual(parseCodes('4A00','0A'),[]);
  assert.deepEqual(parseCodes('4300\n43010171\n43010171','03'),['P0171']);
});

test('reassembles ELM numbered frames with declared byte count and sequence',()=>{
  const expected=['P0301','P0302','P0171','P0174','P0300'];
  assert.deepEqual(parseCodes('00C\r0: 43 05 03 01 03 02\r1: 01 71 01 74 03 00\r','03'),expected);
  assert.deepEqual(parseCodes('00C\r0:430503010302\r1:017101740300AA','03'),expected);
});

test('reassembles headered CAN frames by responder and handles DLC and padding',()=>{
  assert.deepEqual(parseCodes('7E8 04 43 01 03 01\r7E9 04 43 01 03 02','03'),['P0301','P0302']);
  assert.deepEqual(parseCodes('7E8 8 02 47 00 00 00 00 00 00','07'),[]);
  assert.deepEqual(parseCodes('18 DA F1 10 10 0C 43 05 03 01 03 02\n7E9 02 43 00\n18 DA F1 10 21 01 71 01 74 03 00 AA','03'),['P0301','P0302','P0171','P0174','P0300']);
});

test('unknown, bad lengths, mixed bad and good replies, and interrupted frames never return all-clear',()=>{
  for(const raw of [null,'','03\r>','NO DATA','CAN ERROR','43','7F 03 11','47 00','43 02 03 01','43 01 00 00',
    '43 00 00 03 01','43 GG','4300\nSTOPPED','7E8 08 43 00','7e8 04 43 00','010\n0:430501710301',
    '00C\n0:430503010302\n2:017101740300','7E8 10 0C 43 05 03 01 03 02','7E8 21 03 00']) {
    assert.equal(parseCodes(raw,'03'),null,String(raw));
  }
});

test('three services are queried sequentially and keep their independent states',async()=>{
  const requested=[];
  const replies={'03':'43010301','07':'NO DATA','0A':'4A00'};
  const adapter={command:async (cmd)=>{requested.push(cmd);return replies[cmd]}};
  assert.deepEqual(await scanCodes(adapter),[{mode:'03',codes:['P0301']},{mode:'07',codes:null},{mode:'0A',codes:[]}]);
  assert.deepEqual(requested,['03','07','0A']);
  await assert.rejects(scanCodes({command:async()=>{throw Error('Disconnected')}}),/Disconnected/);
});
