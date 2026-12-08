// Mode 01 live readings with headers disabled, or with a CAN responder ID.
// Preserve missing and ambiguous responses as gaps in the recording.
const signals = {
  '0142': {bytes:2,value:([a,b])=>(256*a+b)/1000},
  '010C': {bytes:2, value:([a,b]) => (a*256+b)/4},
  '010D': {bytes:1, value:([a]) => a},
  '0111': {bytes:1, value:([a]) => a*100/255}
};
export function decodeSignal(command, raw) {
  if(command==='ATRV'){
    const match=typeof raw==='string' && raw.trim().match(/^(\d{1,2}(?:\.\d+)?)\s*V$/i);
    return match ? Number(match[1]) : null;
  }
  const signal=signals[command];
  if(!signal || typeof raw!=='string' || raw.length>8192) return null;
  const prefix='41'+command.slice(-2), length=signal.bytes+2;
  const matches=[];
  for(const input of raw.split(/[\r\n>]+/)) {
    let line=input.trim().replace(/^SEARCHING\.{3}\s*/i,'').replace(/[ \t]/g,'').toUpperCase();
    if(!/^[\dA-F]+$/.test(line)) continue;
    const header=line.match(/^(7E[8-F]|18DAF1[\dA-F]{2})/);
    if(header) {
      line=line.slice(header[0].length);
      if(line.length%2 && /^[3-8]/.test(line) && Number(line[0])===(line.length-1)/2) line=line.slice(1);
      const frameLength=length.toString(16).padStart(2,'0');
      if(line.startsWith(frameLength) && line.length>=2+length*2 && line.length<=16 && line.length%2===0) line=line.slice(2,2+length*2);
    }
    if(line.length!==length*2 || !line.startsWith(prefix)) continue;
    const bytes=line.slice(4).match(/../g).map(pair=>Number.parseInt(pair,16));
    matches.push({engine:header?.[0]==='7E8'||header?.[0]==='18DAF110',value:signal.value(bytes)});
  }
  const engine=matches.filter(m=>m.engine), selected=engine.length?engine:matches;
  return selected.length && selected.every(m=>m.value===selected[0].value) ? selected[0].value : null;
}

export function voltageState(cmd,raw){
 if(Number.isFinite(decodeSignal(cmd,raw)))return 'measured';
 const text=raw.trim().replace(/[ \t]/g,'').toUpperCase();
 if((cmd==='ATRV'&&text==='?')||(cmd==='0142'&&/^7F01(?:11|12|31)$/.test(text)))return 'unsupported';
 if(!text||text==='NODATA')return 'unavailable';
 return 'failed';
}
