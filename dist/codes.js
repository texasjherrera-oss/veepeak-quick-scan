// J1979 generic emissions DTCs. Each mode is independent and only a positive,
// well-formed report can represent an empty list. Commands use headers off.
const serviceIds = { '03':'43', '07':'47', '0A':'4A' };
const byteString = /^(?:[0-9A-F]{2})+$/;
const pad = /^(?:00|55|AA)*$/;

export function formatCode(word) {
  const high = parseInt(word[0],16);
  return 'PCBU'[high >> 2] + (high & 3) + word.slice(1);
}

function decodePayload(payload, id, can) {
  if (!byteString.test(payload) || !payload.startsWith(id)) return null;
  let data = payload.slice(2);
  if (data.length === 0) return null;
  // CAN replies have an explicit count byte; legacy transports return code
  // pairs and commonly zero-fill the final group of three. With headers off,
  // the extra count byte distinguishes the two complete payload formats.
  if (data.length % 4 === 2) {
    const count = parseInt(data.slice(0,2),16);
    data = data.slice(2);
    const end = count * 4;
    if (end > data.length || !/^0*$/.test(data.slice(end))) return null;
    data = data.slice(0,end);
    if (/^(?:[0-9A-F]{4})*0000/.test(data)) return null;
  } else if (can) {
    return null;
  }
  const words = data.match(/.{4}/g) || [];
  const last = words.indexOf('0000');
  if (last >= 0 && words.slice(last).some(word => word !== '0000')) return null;
  return (last < 0 ? words : words.slice(0,last)).map(formatCode);
}

function completedFrame(bytes, size) {
  const n = size*2;
  // Without headers, some adapters retain a final CAN frame's padding. It
  // may only follow a complete declared payload.
  if (bytes.length < n || bytes.length > n+14 || !pad.test(bytes.slice(n))) return null;
  return bytes.slice(0,n);
}

export function parseCodes(raw, mode) {
  const sid = serviceIds[mode];
  if (!sid || typeof raw !== 'string' || raw.length > 8192) return null;
  const payloads = [];
  const streams = new Map();
  let numbered = null;
  for (const row of raw.toUpperCase().split(/[\r\n>]+/)) {
    const line = row.replace(/[ \t]/g,'').replace(/^SEARCHING\.{3}/,'');
    if (!line || line === mode) continue;
    if (numbered) {
      const part = line.match(/^([0-9A-F]):((?:[0-9A-F]{2}){1,7})$/);
      if (!part || parseInt(part[1],16) !== numbered.index%16) return null;
      numbered.index++;
      numbered.bytes += part[2];
      if (numbered.bytes.length >= numbered.size*2) {
        const payload = completedFrame(numbered.bytes, numbered.size);
        if (!payload) return null;
        payloads.push([payload,true]);
        numbered = null;
      }
      continue;
    }
    if (/^[0-9A-F]{3}$/.test(line)) {
      const size = parseInt(line,16);
      if (size <= 7) return null;
      numbered = {size, index:0, bytes:''};
      continue;
    }
    const header = line.match(/^(7E[8-F]|18DAF1[0-9A-F]{2})([0-9A-F]+)$/);
    if (!header) {
      payloads.push([line,false]);
      continue;
    }
    const ecu = header[1];
    let frame = header[2];
    // Optional CAN DLC as one hex digit (AT D1).
    if (frame.length%2) {
      if (parseInt(frame[0],16) !== (frame.length-1)/2) return null;
      frame=frame.slice(1);
    }
    if (!byteString.test(frame) || frame.length>16) return null;
    const type = frame[0], sequence = parseInt(frame[1],16);
    if (type === '0') {
      if (streams.has(ecu) || sequence < 2 || sequence > 7) return null;
      const payload = completedFrame(frame.slice(2),sequence);
      if (!payload) return null;
      payloads.push([payload,true]);
    } else if (type === '1') {
      const size = parseInt(frame.slice(1,4),16);
      if (streams.has(ecu) || size <= 7 || frame.length !== 16) return null;
      streams.set(ecu,{size,index:1,bytes:frame.slice(4)});
    } else if (type === '2') {
      const stream = streams.get(ecu);
      if (!stream || sequence !== stream.index%16 || frame.length < 4) return null;
      stream.index++;
      stream.bytes += frame.slice(2);
      if (stream.bytes.length >= stream.size*2) {
        const payload = completedFrame(stream.bytes,stream.size);
        if (!payload) return null;
        payloads.push([payload,true]);
        streams.delete(ecu);
      } else if (frame.length !== 16) return null;
    } else return null;
  }
  if (streams.size || numbered || !payloads.length) return null;
  const unique = new Set();
  for (const [payload,can] of payloads) {
    const decoded = decodePayload(payload,sid,can);
    if (!decoded) return null;
    for (const code of decoded) unique.add(code);
  }
  return Array.from(unique);
}

export async function scanCodes(adapter) {
  const reports = [];
  for (const mode of ['03','07','0A']) {
    const raw = await adapter.command(mode,15000);
    reports.push({mode,codes:parseCodes(raw,mode)});
  }
  return reports;
}
