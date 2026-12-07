// The live adapter runs with headers off. Require one complete frame-zero
// response per field so conflicting controller replies cannot become one value.
import {formatCode} from './codes.js?v=12';

const fields=[
 ['04','load',1,n=>n*100/255],['05','c',1,n=>n-40],
 ['0C','rpm',2,n=>n/4],['0D','kph',1,n=>n],['11','throttle',1,n=>n*100/255]
];

async function field(command,pid,size){
 const request='02'+pid+'00';
 const raw=await command(request,15000);
 const rows=raw.toUpperCase().split(/[\r\n>]+/).map(line=>line.replace(/[ \t]/g,'').replace(/^SEARCHING\.{3}/,'')).filter(line=>line&&line!==request);
 if(rows.length!==1)return null;
 const prefix='42'+pid+'00',data=rows[0].slice(prefix.length);
 if(!rows[0].startsWith(prefix)||data.length!==size*2||!/^[0-9A-F]+$/.test(data))return null;
 return parseInt(data,16);
}

export async function readFreeze(command){
 const word=await field(command,'02',2);
 if(word===null)return {state:'unavailable'};
 if(word===0)return {state:'empty'};
 const values={};
 for(const [pid,key,size,decode] of fields){
  const value=await field(command,pid,size);
  values[key]=value===null?null:decode(value);
 }
 return {state:'saved',code:formatCode(word.toString(16).toUpperCase().padStart(4,'0')),values};
}
