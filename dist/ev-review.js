export function summarizeCells(text){
 const items=text.trim().split(/[\s,;]+/);
 if(items.length<2||items.length>2048||items.some(v=>!/^\d+(?:\.\d+)?$/.test(v)))return null;
 const volts=items.map(Number);
 if(volts.some(v=>!Number.isFinite(v)||v<=0||v>10))return null;
 const low=Math.min(...volts),high=Math.max(...volts);
 return {count:volts.length,low,high,spread:Math.round((high-low)*1000)};
}
