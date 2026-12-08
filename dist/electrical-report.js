export function phaseRuns(points){
 const runs=[];
 let current=null;
 for(const row of points){
  const phase=row.phase||'baseline';
  if(current?.session!==row.session||current?.phase!==phase){
   current={phase,session:row.session,rows:[]};
   runs.push(current);
  }
  if(Number.isFinite(row.moduleV)||Number.isFinite(row.adapterV))current.rows.push(row);
 }
 return runs.filter(run=>run.rows.length);
}

export function phaseStats(rows){
 const times=[],speeds=[],differences=[];
 for(const row of rows){
  for(const key of ['moduleV','adapterV']){
   if(!Number.isFinite(row[key]))continue;
   const time=Date.parse(row[key+'At']||row.at);
   if(Number.isFinite(time))times.push(time);
  }
  if(Number.isFinite(row.rpm))speeds.push(row.rpm);
  if(Number.isFinite(row.moduleV)&&Number.isFinite(row.adapterV))differences.push(row.moduleV-row.adapterV);
 }
 return {first:times.length?new Date(Math.min(...times)).toISOString():null,last:times.length?new Date(Math.max(...times)).toISOString():null,
  rpm:speeds.length?[Math.min(...speeds),Math.max(...speeds)]:null,pairs:differences.length,
  delta:differences.length?differences.reduce((sum,v)=>sum+v,0)/differences.length:null};
}
