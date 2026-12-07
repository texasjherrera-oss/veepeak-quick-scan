// Run with node --test tests/elm.test.mjs. Fake GATT devices never use a vehicle.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source = await readFile(new URL('../dist/elm.js',import.meta.url));
const {openAdapter,coolant} = await import('data:text/javascript;base64,'+source.toString('base64'));
const tick = () => new Promise(resolve => setImmediate(resolve));
const full = short => '0000'+short+'-0000-1000-8000-00805f9b34fb';

function fixture(useWithoutResponse = false) {
  const device = new EventTarget();
  const rx = Object.assign(new EventTarget(),{uuid:full('fff1'),properties:{notify:true},startNotifications:async()=>rx});
  const writes = [];
  const write = async bytes => { writes.push(new TextDecoder().decode(bytes)); };
  const tx = {uuid:full('fff2'),properties:{write:!useWithoutResponse,writeWithoutResponse:useWithoutResponse}};
  if (useWithoutResponse) tx.writeValueWithoutResponse = write;
  else tx.writeValueWithResponse = write;
  const service = {getCharacteristics:async()=>[tx,rx]};
  device.gatt = {
    connected:false,
    connect:async()=>{device.gatt.connected=true;return device.gatt;},
    getPrimaryService:async id=>{assert.equal(id,full('fff0'));return service;},
    disconnect:()=>{device.gatt.connected=false;device.dispatchEvent(new Event('gattserverdisconnected'));}
  };
  let choices = 0;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{bluetooth:{requestDevice: async options=>{
    choices++;assert.equal(options.acceptAllDevices,true);assert.deepEqual(options.optionalServices,[full('fff0')]);return device;
  }}}});
  function notify(textOrBytes) {
    const bytes = typeof textOrBytes === 'string' ? new TextEncoder().encode(textOrBytes) : textOrBytes;
    const padded = new Uint8Array(bytes.length+2);
    padded.set(bytes,1);
    rx.value = new DataView(padded.buffer,1,bytes.length);
    rx.dispatchEvent(new Event('characteristicvaluechanged'));
  }
  return {device,rx,tx,service,writes,notify,choices:()=>choices};
}

test('parses complete payloads, CAN frames, echo and status messages',()=>{
  for(const [raw,expected] of [
    ['0105\rSEARCHING...\r41 05 82\r>',90], ['SEARCHING...410500>',-40],
    ['4105FF',215],['7E8 03 41 05 7B',83],['7E8 8 03 41 05 7B 00 00 00 00',83],
    ['18 DA F1 10 03 41 05 64',60],['7E9 03 41 05 02\r7E8 03 41 05 7B',83]
  ]) assert.equal(coolant(raw),expected,raw);
  for(const raw of [null,0,'','0105\rNO DATA\r>','7F 01 11','error410578','4105','410588FF',
    '410D41','BUS ERROR','7E8 02 41 05 00','7E8 08 41 05 88','410541\r410500','G410500']) {
    assert.equal(coolant(raw),null,String(raw));
  }
});

test('chooser runs before openAdapter yields, fragments resolve at prompt, commands serialized', async()=>{
  const f=fixture();let dropped=0;
  const opening=openAdapter(()=>dropped++);
  assert.equal(f.choices(),1);
  const link=await opening;
  const value=link.command('01 05');await tick();
  await assert.rejects(link.command('0100'),{name:'InvalidStateError'});
  f.notify('01 05\r41 0');f.notify('5 82\r');f.notify('>');
  assert.equal(await value,'41 05 82');assert.deepEqual(f.writes,['0105\r']);
  await assert.rejects(link.command('04'),{name:'NotSupportedError'});
  await assert.rejects(link.command('0105\r04'),{name:'NotSupportedError'});
  link.close();assert.equal(f.device.gatt.connected,false);assert.equal(dropped,0);
});

test('disconnect and timeout both reject in-flight operations once',async()=>{
  for(const timed of [false,true]) {
    const f=fixture(true);const drops=[];
    const link=await openAdapter(e=>drops.push(e.name));
    const reply=link.command('ATZ',timed?8:500);
    if (!timed) f.device.gatt.disconnect();
    const name=timed?'TimeoutError':'NetworkError';
    await assert.rejects(reply,{name});assert.deepEqual(drops,[name]);
    f.notify('41 05 80\r>');await assert.rejects(link.command('0105'),{name:'NetworkError'});
    link.close();assert.deepEqual(drops,[name]);
  }
});

test('prompt may arrive before write acknowledgement; invalid bytes and failed setup release GATT',async()=>{
  const f=fixture();const drops=[];let ack;
  f.tx.writeValueWithResponse=()=>new Promise(resolve=>{ack=resolve;f.notify('ELM327 v1.4\r>')});
  const link=await openAdapter(e=>drops.push(e.name));const first=link.command('ATI');
  await tick();await assert.rejects(link.command('ATI'),{name:'InvalidStateError'});
  ack();assert.equal(await first,'ELM327 v1.4');
  const noisy=link.command('0105'); f.notify(Uint8Array.of(0,33));
  await assert.rejects(noisy,{name:'DataError'});assert.deepEqual(drops,['DataError']);
  const bad=fixture();bad.service.getCharacteristics=async()=>[bad.rx];
  await assert.rejects(openAdapter(),{name:'NotSupportedError'});assert.equal(bad.device.gatt.connected,false);
});

test('manual close cancels outstanding reply, failed writes disconnect',async()=>{
  const f=fixture();const link=await openAdapter();
  const reply=link.command('0105');link.close();
  await assert.rejects(reply,{name:'AbortError'});
  const b=fixture(true);b.tx.writeValueWithoutResponse=async()=>{throw new Error('write failed')};
  const failing=await openAdapter();
  await assert.rejects(failing.command('0105'),/write failed/);assert.equal(b.device.gatt.connected,false);
});

test('reports the failing step for an opaque browser error',async()=>{
  const f=fixture(),steps=[];
  f.device.gatt.getPrimaryService=async()=>{throw 2};
  await assert.rejects(openAdapter(null,step=>steps.push(step)),error=>error===2);
  assert.deepEqual(steps,['chooser','gatt','service','retry','gatt','service','retry','gatt','service']);
  assert.equal(f.choices(),1);
  assert.equal(f.device.gatt.connected,false);
});

test('first vehicle timeout recovers with one device selection',async()=>{
  const f=fixture(),drops=[];let count=0;
  const link=await openAdapter(e=>drops.push(e),()=>{},async link=>{
    count++;
    if(count===1) await link.command('0105',5);
    else { const reply=link.command('0105');await tick();f.notify('41057A>');assert.equal(coolant(await reply),82); }
  });
  assert.equal(f.choices(),1);assert.equal(count,2);assert.deepEqual(drops,[]);
  link.close();
});

test('established session can reopen the selected adapter after link loss and poll again',async()=>{
  const f=fixture();let initializations=0;
  const losses=[];
  const first=await openAdapter(e=>losses.push(e.name),()=>{},async()=>{initializations++});
  const interrupted=first.command('010C');await tick();
  f.device.gatt.disconnect();await assert.rejects(interrupted,{name:'NetworkError'});
  const resumed=await first.reconnect();
  const reading=resumed.command('0105');await tick();f.notify('41057A>');
  assert.equal(coolant(await reading),82);assert.equal(initializations,2);
  assert.equal(f.choices(),1);assert.deepEqual(losses,['NetworkError']);resumed.close();
});
