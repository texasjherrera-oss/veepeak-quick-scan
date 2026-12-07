// Each positive PID 01 reply represents one reporting controller.
const common=['Misfire|Fallas de encendido','Fuel system|Sistema de combustible','Comprehensive components|Componentes integrales'];
const spark=['Catalyst|Catalizador','Heated catalyst|Catalizador calentado','Evaporative system|Sistema evaporativo','Secondary air|Aire secundario','A/C refrigerant|Refrigerante del A/C','Oxygen sensor|Sensor de oxígeno','Oxygen sensor heater|Calentador del sensor de oxígeno','EGR / VVT'];
const compression=['NMHC catalyst|Catalizador NMHC','NOx / SCR',null,'Boost pressure|Presión de sobrealimentación',null,'Exhaust gas sensor|Sensor de gases de escape','Particulate filter|Filtro de partículas','EGR / VVT'];

export function readiness(raw){
 const reports=[];
 for(const row of raw.toUpperCase().split(/[\r\n>]+/)){
  const line=row.replace(/\s/g,'').replace(/^SEARCHING\.{3}/,'');
  if(!line||line==='0101')continue;
  if(!/^4101[0-9A-F]{8}$/.test(line))return null;
  const [a,b,c,d]=line.slice(4).match(/../g).map(v=>parseInt(v,16));
  const monitors=[];
  function add(names,support,incomplete){
   names.forEach((name,i)=>{if(name)monitors.push({name,state:!(support&(1<<i))?'unsupported':incomplete&(1<<i)?'incomplete':'complete'})});
  }
  add(common,b,b>>4);
  add(b&8?compression:spark,c,d);
  reports.push({mil:Boolean(a&128),count:a&127,monitors});
 }
 return reports.length?reports:null;
}
