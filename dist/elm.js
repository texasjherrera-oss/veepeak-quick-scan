// Bluetooth serial transport for the FFF0 ELM-style profile. Command callers
// receive a complete ASCII response (without its final prompt or command echo).
const SERVICE = '0000fff0-0000-1000-8000-00805f9b34fb';
const RECEIVE = 0xfff1;
const TRANSMIT = 0xfff2;
const commands = new Set([
  'ATZ', 'ATD', 'ATI', 'ATE0', 'ATL0', 'ATS0', 'ATS1', 'ATH0', 'ATSP0',
  '020200','020400','020500','020C00','020D00','021100',
  'ATRV','0142','ATDP', 'ATDPN', '0100', '0101', '0105', '010C', '010D', '0111', '03', '07', '0A'
]);
const ascii = new TextDecoder();
const encoder = new TextEncoder();
const maxReply = 8192;

function transportError(name, message) {
  return new DOMException(message, name);
}

function removeEcho(text, cmd) {
  return text.split(/[\r\n]+/).map(line => line.trim())
    .filter(line => line && line.replace(/ /g, '').toUpperCase() !== cmd).join('\n');
}

function canReceive(ch) {
  return ch.properties?.notify || ch.properties?.indicate;
}
function canWrite(ch) {
  return ch.properties?.write || ch.properties?.writeWithoutResponse;
}

function findCharacteristic(list, shortId, accepts) {
  const uuid = '0000'+shortId.toString(16)+'-0000-1000-8000-00805f9b34fb';
  const matches = list.filter(accepts);
  return matches.find(ch => ch.uuid === uuid) || (matches.length === 1 ? matches[0] : list.find(ch => String(ch.uuid).toLowerCase() === uuid));
}

function send(ch, bytes) {
  if (ch.properties?.write && ch.writeValueWithResponse) return ch.writeValueWithResponse(bytes);
  if (ch.properties?.writeWithoutResponse && ch.writeValueWithoutResponse) return ch.writeValueWithoutResponse(bytes);
  // Older Web Bluetooth implementations use the original combined write method.
  return ch.writeValue(bytes);
}

async function connect(device, onDisconnect, progress) {
  let rx, tx, active, closed = false, ready = false;
  function settle(error, reply) {
    if (!active) return;
    const task = active;
    active = null;
    clearTimeout(task.timer);
    task.observeReply?.(task.buffer, error);
    if (error) task.reject(error);
    else task.resolve(removeEcho(reply, task.command));
  }
  function dispose(error, notify) {
    if (closed) return;
    closed = true;
    device.removeEventListener('gattserverdisconnected', lost);
    rx?.removeEventListener('characteristicvaluechanged', receive);
    settle(error);
    if (device.gatt?.connected) device.gatt.disconnect();
    if (notify && ready) onDisconnect?.(error);
  }
  function lost() {
    dispose(transportError('NetworkError', 'The Bluetooth adapter disconnected.'), true);
  }
  function receive(event) {
    if (!active || active.reply !== null) return;
    const view = event.target.value;
    // Only ASCII printable characters, CR, LF and horizontal tab are legal here.
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    if (bytes.some(c => c !== 9 && c !== 10 && c !== 13 && (c < 32 || c > 126))) {
      dispose(transportError('DataError', 'Unexpected adapter response encoding.'), true);
      return;
    }
    active.buffer += ascii.decode(bytes);
    if (active.buffer.length > maxReply) {
      dispose(transportError('DataError', 'The adapter reply exceeded the supported length.'), true);
      return;
    }
    const prompt = active.buffer.indexOf('>');
    if (prompt === -1) return;
    active.reply = active.buffer.slice(0,prompt);
    if (active.written) settle(null,active.reply);
  }

  device.addEventListener('gattserverdisconnected', lost);
  try {
    if (!device.gatt) throw transportError('NotSupportedError', 'No Bluetooth GATT interface.');
    progress('gatt');
    const server = await device.gatt.connect();
    progress('service');
    const service = await server.getPrimaryService(SERVICE);
    progress('channels');
    const characteristics = await service.getCharacteristics();
    rx = findCharacteristic(characteristics, RECEIVE, canReceive);
    tx = findCharacteristic(characteristics, TRANSMIT, canWrite);
    if (!rx || !tx) throw transportError('NotSupportedError', 'The adapter does not expose the expected notify and write characteristics.');
    rx.addEventListener('characteristicvaluechanged', receive);
    progress('notify');
    await rx.startNotifications();
    if (closed || !device.gatt.connected) throw transportError('NetworkError', 'The adapter disconnected during setup.');
    ready = true;
  } catch (error) {
    dispose(error, false);
    throw error;
  }

  function command(input, timeout = 6000, observeReply) {
    const cmd = typeof input === 'string' ? input.toUpperCase().replace(/ /g,'') : '';
    if (!commands.has(cmd)) return Promise.reject(transportError('NotSupportedError', 'Command outside this read-only session.'));
    if (!Number.isFinite(timeout) || timeout <= 0 || timeout > 120000) return Promise.reject(new RangeError('Invalid command timeout.'));
    if (closed || !device.gatt.connected) return Promise.reject(transportError('NetworkError','The adapter is disconnected.'));
    if (active) return Promise.reject(transportError('InvalidStateError','An adapter request is already in progress.'));
    return new Promise((resolve,reject) => {
      const timer = setTimeout(() => dispose(transportError('TimeoutError', 'The adapter did not finish its reply in time.'), true), timeout);
      const task = {command:cmd, observeReply, timer, resolve, reject, buffer:'', reply:null, written:false};
      active = task;
      // A notification can precede the GATT write acknowledgement.
      Promise.resolve().then(() => {
        if (active === task) return send(tx, encoder.encode(cmd+'\r'));
      }).then(() => {
        if (active !== task) return;
        task.written = true;
        if (task.reply !== null) settle(null, task.reply);
      }).catch(error => { if (active === task) dispose(error, true); });
    });
  }
  return { command, close: () => dispose(transportError('AbortError','Adapter session closed.'), false) };
}

export function openAdapter(onDisconnect, progress = () => {}, initialize, current = () => true) {
  const bluetooth = globalThis.navigator?.bluetooth;
  if (!bluetooth?.requestDevice) return Promise.reject(transportError('NotSupportedError','Web Bluetooth is unavailable.'));
  // requestDevice must execute in the original click handler's activation.
  progress('chooser');
  return bluetooth.requestDevice({
    acceptAllDevices:true,
    optionalServices:[SERVICE]
  }).then(device => {
    async function establish() {
      for (let attempt = 1; attempt <= 3; attempt++) {
        if (!current()) throw transportError('AbortError','Connection cancelled.');
        let link, initialized = false;
        try {
          link = await connect(device, error => {
            if (initialized) onDisconnect?.(error);
          }, progress);
          if (!current()) throw transportError('AbortError','Connection cancelled.');
          if (initialize) await initialize(link);
          if (!current() || !device.gatt.connected) throw transportError('NetworkError','Connection interrupted.');
          initialized = true;
          return {...link, reconnect: establish};
        } catch (error) {
          link?.close();
          const transient = typeof error === 'number' || ['NetworkError','TimeoutError'].includes(error?.name);
          if (!current() || !transient || attempt === 3) throw error;
          progress('retry',attempt + 1);
          await new Promise(resolve => setTimeout(resolve, 650 * attempt));
        }
      }
    }
    return establish();
  });
}

export function coolant(raw) {
  if (typeof raw !== 'string' || raw.length > maxReply) return null;
  // The live flow requests headers off. Also accept standard CAN response
  // identifiers when the adapter retains headers. Require a full 41 05 payload.
  const results = [];
  for (let line of raw.split(/[\r\n>]+/)) {
    line = line.trim().replace(/^SEARCHING\.{3}\s*/i,'').replace(/[ \t]/g,'').toUpperCase();
    if (!line || !/^[0-9A-F]+$/.test(line)) continue;
    let responder = '';
    const header = line.match(/^(7E[8-F]|18DAF1[0-9A-F]{2})/);
    if (header) {
      responder = header[1];
      line = line.slice(responder.length);
      // With headers enabled a CAN frame normally contains a single-frame
      // ISO-TP length byte. Some adapters also show the CAN display DLC.
      const dlc = line.match(/^([3-8])03(4105[0-9A-F]{2}(?:[0-9A-F]{2}){0,4})$/);
      if (dlc && Number(dlc[1]) === 1 + dlc[2].length/2) line = '03'+dlc[2];
      const frame = line.match(/^03(4105[0-9A-F]{2})(?:[0-9A-F]{2}){0,4}$/);
      if (frame) line = frame[1];
    }
    if (/^4105[0-9A-F]{2}$/.test(line)) results.push({responder,value:parseInt(line.slice(4),16)-40});
  }
  if (!results.length) return null;
  const engine = results.filter(r => r.responder === '7E8' || r.responder === '18DAF110');
  const values = (engine.length ? engine : results).map(r => r.value);
  return values.every(v => v === values[0]) ? values[0] : null;
}
