import {phaseRuns,phaseStats,compareVoltageMeans,voltageSampleQuality} from './electrical-report.js?v=19';
import {readFreeze} from './freeze.js';
import {readiness} from './readiness.js';
import {openAdapter,coolant} from './elm.js?v=14';
import {decodeSignal,voltageState} from './signals.js?v=14';
import {scanCodes} from './codes.js?v=12';

const $=id=>document.getElementById(id);
function read(key){try{return localStorage.getItem(key)}catch{return null}}
const es=read('qs-lang')==='es',us=read('qs-units')==='us';
const t=(en,sp)=>es?sp:en;
const locale=es?'es':'en';
document.documentElement.lang=locale;
document.documentElement.classList.toggle('dark',read('qs-theme')==='dark');
const labels={
 title:t('Live vehicle scan','Escaneo en vivo'),intro:t('Test vehicle · 2022 Ford Explorer ST-Line · Rear-wheel drive','Vehículo de prueba · Ford Explorer ST-Line 2022 · Tracción trasera'),
 caption:t('Live readings','Lecturas en vivo'),coolLabel:t('Engine coolant temperature','Temperatura del refrigerante del motor'),
 rpmLabel:t('Engine speed','Régimen del motor'),speedLabel:t('Vehicle speed','Velocidad del vehículo'),throttleLabel:t('Throttle position','Posición del acelerador'),
 history:t('Saved readings','Lecturas guardadas'),trendLabel:t('Signal','Señal'),viewLabel:t('Display','Vista'),
 connect:t('Connect Veepeak','Conectar Veepeak'),stop:t('Disconnect','Desconectar'),download:t('Export CSV','Exportar CSV'),back:t('Guided diagnosis','Diagnóstico guiado'),
 instructions:t('With the vehicle parked, plug in the adapter, switch the ignition on, and close other scanner apps. Select VEEPEAK in the device chooser.','Con el vehículo estacionado, conecta el adaptador, enciende el contacto y cierra otras apps de diagnóstico. Selecciona VEEPEAK en la lista.'),
 codeTitle:t('Diagnostic trouble codes','Códigos de diagnóstico'),codeHelp:t('Read stored, pending and permanent emissions codes. Select a returned code to open guided diagnosis.','Lee los códigos de emisiones almacenados, pendientes y permanentes. Selecciona un código para abrir el diagnóstico guiado.'),
 readyTitle:t('Emissions readiness','Monitores de emisiones'),readyHelp:t('Monitor completion since codes were last cleared.','Estado de los monitores desde el último borrado de códigos.'),ready:t('Check readiness','Consultar monitores'),
 freezeTitle:t('Fault freeze frame','Datos congelados de la falla'),freeze:t('Read freeze frame','Leer datos congelados'),
 logLabel:t('Voltage diagnostic log','Registro de voltaje'),electricalTitle:t('Battery & charging system','Batería y sistema de carga'),monitorLabel:t('Record voltage during live scans','Registrar voltaje durante el escaneo'),moduleLabel:t('Control module voltage','Voltaje del módulo de control'),adapterLabel:t('Adapter supply voltage','Voltaje de alimentación del adaptador'),voltHint:t('Compare ignition-on and engine-running readings with RPM. Voltage alone cannot establish battery health or alternator output current.','Compara las lecturas con contacto puesto y con el motor en marcha junto con las rpm. El voltaje por sí solo no determina la salud de la batería ni la corriente del alternador.'),
 phaseLabel:t('Test condition','Condición de prueba'),loadHelp:t('While parked, record a baseline, switch on headlights and cabin fan, select Load applied, then turn them off and select Recovery. Export the phase averages to compare.','Con el vehículo estacionado, registra la referencia, enciende los faros y el ventilador y selecciona Carga aplicada. Apágalos y selecciona Recuperación. Exporta los promedios para comparar.'),
 lowLabel:t('Alert below (V, optional)','Alerta inferior (V, opcional)'),highLabel:t('Alert above (V, optional)','Alerta superior (V, opcional)'),electricalExport:t('Export electrical report','Exportar informe eléctrico'),
 report:t('Export scan report','Exportar informe del escaneo'),scan:t('Read codes','Leer códigos')
};
for(const [id,label] of Object.entries(labels))$(id).textContent=label;
let exportUrl, exportFile;
function presentExport(name,contents,type){
 const link=$('saveFile'),preview=$('exportText');
 if(exportUrl)URL.revokeObjectURL(exportUrl);
 const blob=new Blob([contents],{type});
 exportUrl=URL.createObjectURL(blob);
 link.href=exportUrl;link.download=name;link.textContent=t('Download file','Descargar archivo');
 exportFile=null;
 try{
  const file=new File([blob],name,{type});
  if(navigator.share && navigator.canShare?.({files:[file]}))exportFile=file;
 }catch{}
 link.hidden=Boolean(exportFile);
 $('shareFile').hidden=!exportFile;
 $('shareFile').textContent=t('Share or save file','Compartir o guardar archivo');
 $('copyFile').textContent=t('Copy text','Copiar texto');
 $('exportName').textContent=name;
 preview.value=contents;preview.setAttribute('aria-label',name);
 $('exportPanel').hidden=false;
 $('exportStatus').textContent=t('Your export is ready. Choose how to save it.','Tu archivo está listo. Elige cómo guardarlo.');
 $('exportPanel').scrollIntoView({block:'nearest'});
}
$('shareFile').onclick=async()=>{
 if(!exportFile)return;
 try{await navigator.share({files:[exportFile]})}
 catch(error){if(error?.name!=='AbortError')$('exportStatus').textContent=t('Sharing is unavailable. Use Copy text below.','No se puede compartir. Usa Copiar texto.')}
};
$('copyFile').onclick=async()=>{
 const preview=$('exportText');
 try{await navigator.clipboard.writeText(preview.value);$('exportStatus').textContent=t('Copied.','Texto copiado.')}
 catch{preview.focus();preview.select();preview.setSelectionRange(0,preview.value.length);$('exportStatus').textContent=t('Text selected. Use Copy in the selection menu.','Texto seleccionado. Usa Copiar en el menú de selección.')}
};
const signals=[
 {key:'c',id:'reading',label:labels.coolLabel,cmd:'0105',unit:us?'°F':'°C'},
 {key:'rpm',id:'rpm',label:labels.rpmLabel,cmd:'010C',unit:'rpm'},
 {key:'kph',id:'speed',label:labels.speedLabel,cmd:'010D',unit:us?'mph':'km/h'},
 {key:'throttle',id:'throttle',label:labels.throttleLabel,cmd:'0111',unit:'%'},
 {key:'moduleV',id:'moduleV',label:labels.moduleLabel,cmd:'0142',unit:'V',electrical:true},
 {key:'adapterV',id:'adapterV',label:labels.adapterLabel,cmd:'ATRV',unit:'V',electrical:true}
];
for(const signal of signals) $('series').add(new Option(signal.label,signal.key));
const modeLabels={'03':t('Stored','Almacenados'),'07':t('Pending','Pendientes'),'0A':t('Permanent','Permanentes')};
const storeKey='qs-live-coolant-v1';
const disconnected=t('Disconnected','Desconectado');
let points=[];
try{
 const saved=JSON.parse(read(storeKey));
 if(Array.isArray(saved)) points=saved.filter(p=>p&&(Number.isFinite(p.c)||p.c===null)&&Number.isFinite(Date.parse(p.at))).slice(-3600);
}catch{}
let active=null,generation=0,storageFailed=false,scanRequested=false;
const phases={baseline:t('Baseline','Referencia'),off:t('Ignition on, engine off','Contacto puesto, motor apagado'),start:t('Starting observation','Observación de arranque'),running:t('Engine running','Motor en marcha'),load:t('Load applied','Carga aplicada'),recovery:t('Recovery','Recuperación')};
for(const [key,label] of Object.entries(phases))$('voltagePhase').add(new Option(label,key));
const voltageSources=signals.filter(s=>s.electrical);
const voltageLog=[];
const states={disabled:t('Disabled','Desactivado'),unavailable:t('Unavailable','No disponible'),unsupported:t('Unsupported','No compatible'),failed:t('Failed','Error')};
function resetVoltage(){
 for(const s of voltageSources)$(s.id).textContent=states[$('monitorVoltage').checked?'unavailable':'disabled'];
}
$('monitorVoltage').onchange=resetVoltage;
resetVoltage();
function logVoltage(cmd,state,raw,error){
 const line=[new Date().toISOString(),cmd,states[state]||state,JSON.stringify(raw),error?.message||''].join(' · ');
 voltageLog.push(line);if(voltageLog.length>100)voltageLog.shift();
 $('voltageLog').textContent=voltageLog.slice().reverse().join('\n');
}
function voltageSummary(source,values){
 const avg=values.reduce((sum,v)=>sum+v,0)/values.length;
 return source.label+' · '+t('Min / avg / max','Mín / prom / máx')+' · '+[Math.min(...values),avg,Math.max(...values)].map(v=>displayValue(source,v)).join(' / ')+' · n='+values.length;
}
$('electricalExport').onclick=()=>{
 const lines=[labels.electricalTitle,labels.voltHint];
 const missing=t('Unavailable','No disponible');
 let previous=null,baseline=null;
 for(const run of phaseRuns(points)){
  const {phase,rows}=run;
  if(previous?.session!==run.session)baseline=null;
  if(phase==='baseline')baseline=run;
  const stats=phaseStats(rows);
  lines.push('',phases[phase],t('First voltage sample','Primera muestra de voltaje')+' · '+(stats.first||missing),
   t('Last voltage sample','Última muestra de voltaje')+' · '+(stats.last||missing),
   t('Engine speed range','Intervalo de régimen del motor')+' · '+(stats.rpm?stats.rpm.join('–')+' rpm':missing),
   t('Average module minus adapter','Diferencia promedio: módulo menos adaptador')+' · '+(stats.pairs?stats.delta.toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2})+' V · n='+stats.pairs:missing));
  for(const s of voltageSources){
   const values=rows.map(p=>p[s.key]).filter(Number.isFinite);
   lines.push(values.length?voltageSummary(s,values):s.label+' · '+missing);
   const q=voltageSampleQuality(rows,s.key);
   const fmt=v=>v===null?missing:(v/1000).toLocaleString(locale,{maximumFractionDigits:3})+' s';
   lines.push(t('Observed minimum timestamp','Hora del mínimo observado')+' · '+(q.minAt||missing),
    t('Observed voltage spread (not ripple)','Variación observada (no rizado)')+' · '+(q.spread===null?missing:displayValue(s,q.spread)),
    t('Mean / longest receipt interval','Intervalo medio / máximo de recepción')+' · '+fmt(q.meanGapMs)+' / '+fmt(q.maxGapMs),
    t('Missing in retained phase rows / untimed / non-increasing timestamps','Ausentes en filas retenidas / sin hora / horas no crecientes')+' · '+[q.missing,q.untimed,q.nonIncreasing].join(' / '),
    t('Observed samples may miss the actual cranking minimum.','Las muestras pueden omitir el mínimo real de arranque.'));
  }
  if(phase==='load'||phase==='recovery'){
   const refs=[['baseline',baseline]];
   if(phase==='recovery')refs.push(['load',previous?.phase==='load'?previous:null]);
   for(const [name,reference] of refs){
    lines.push(t('Change in average voltage vs. ','Cambio del voltaje promedio respecto a ')+phases[name]);
    for(const source of voltageSources){
     const change=compareVoltageMeans(run,reference,source.key);
     lines.push(source.label+' · '+(change===null?missing:change.toLocaleString(locale,{signDisplay:'exceptZero',minimumFractionDigits:2,maximumFractionDigits:2})+' V'));
    }
   }
  }
  previous=run;
 }
 presentExport('Quick-Scan-electrical.txt',lines.join('\n'),'text/plain');
};
function displayValue(signal,value) {
 if(!Number.isFinite(value)) return '—';
 if(signal.key==='c'&&us)value=value*9/5+32;
 if(signal.key==='kph'&&us)value=value/1.609344;
 return value.toLocaleString(locale,{maximumFractionDigits:1})+' '+signal.unit;
}
const views={trend:t('Trend line','Gráfica de tendencia'),dial:t('Needle dial','Indicador de aguja'),bar:t('Bar gauge','Indicador de barra')};
for(const [key,label] of Object.entries(views))$('graphView').add(new Option(label,key));
const savedView=read('qs-graph-view');
if(Object.hasOwn(views,savedView))$('graphView').value=savedView;
function drawInstrument(signal,value,view){
 const canvas=$('instrument');
 canvas.hidden=view==='trend'||!Number.isFinite(value);
 if(canvas.hidden)return;
 const bounds={c:[-40,150],rpm:[0,8000],kph:[0,240],throttle:[0,100],moduleV:[0,16],adapterV:[0,16]};
 const [min,baseMax]=bounds[signal.key];
 const max=Math.max(baseMax,Math.ceil(value/50)*50);
 const fraction=Math.max(0,Math.min(1,(value-min)/(max-min)));
 const ctx=canvas.getContext('2d'),style=getComputedStyle(canvas);
 const ink=style.color,brand=style.getPropertyValue('--brand'),track=style.getPropertyValue('--line');
 ctx.clearRect(0,0,640,240);
 const dial=view==='dial',left=dial?182:30,right=640-left;
 if(dial){
  const center=320,base=160,radius=138;
  ctx.beginPath();ctx.arc(center,base,radius,Math.PI,2*Math.PI);ctx.lineWidth=14;ctx.strokeStyle=track;ctx.stroke();
  ctx.strokeStyle=ink;ctx.lineWidth=2;
  for(let i=0;i<=10;i++){
   const angle=Math.PI*(1+i/10),x=Math.cos(angle),y=Math.sin(angle);
   ctx.beginPath();ctx.moveTo(center+125*x,base+125*y);ctx.lineTo(center+134*x,base+134*y);ctx.stroke();
  }
  const angle=Math.PI*(1+fraction);
  ctx.strokeStyle=brand;ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(center,base);ctx.lineTo(center+117*Math.cos(angle),base+117*Math.sin(angle));ctx.stroke();
  ctx.fillStyle=brand;ctx.beginPath();ctx.arc(center,base,9,0,2*Math.PI);ctx.fill();
 }else{
  ctx.fillStyle=track;ctx.fillRect(left,110,right-left,26);
  ctx.fillStyle=brand;ctx.fillRect(left,110,(right-left)*fraction,26);
 }
 ctx.fillStyle=ink;ctx.font='22px system-ui';ctx.textAlign=dial?'center':'left';ctx.fillText(displayValue(signal,min),left,dial?192:168);
 ctx.textAlign=dial?'center':'right';ctx.fillText(displayValue(signal,max),right,dial?192:168);
 ctx.textAlign='center';ctx.font='bold 32px system-ui';ctx.fillText(displayValue(signal,value),320,dial?230:87);
 canvas.setAttribute('aria-label',[signal.label,views[view],displayValue(signal,value)].join(' · '));
}
function archiveInfo(){
 const signal=signals.find(s=>s.key===$('series').value)||signals[0];
 const chart=$('trend'),last=points.at(-1);
 const rows=last?points.slice(-90).filter(p=>p.session===last.session):[];
 const samples=rows.filter(p=>Number.isFinite(p[signal.key]));
 const values=samples.map(p=>p[signal.key]);
 const time=p=>Date.parse(p[signal.key+'At']||p.at);
 const summary=$('trendSummary');
 summary.hidden=!samples.length;
 if(signal.electrical && samples.length){
  const mean=values.reduce((sum,value)=>sum+value,0)/values.length;
  $('voltStats').textContent=signal.label+' · '+t('Recent average','Promedio reciente')+' '+displayValue(signal,mean);
 }else $('voltStats').textContent='';
 if(samples.length){
  const seconds=Math.max(0,Math.round((time(samples.at(-1))-time(samples[0]))/1000));
  const count=samples.length.toLocaleString(locale)+' '+(samples.length===1?t('sample','muestra'):t('samples','muestras'));
  summary.textContent=[t('Low','Mínimo')+' '+displayValue(signal,Math.min(...values)),
   t('High','Máximo')+' '+displayValue(signal,Math.max(...values)), count+' · '+seconds.toLocaleString(locale)+' s'].join(' · ');
 }
 const view=$('graphView').value;
 // A partial polling cycle has coolant before the remaining sensors arrive.
 const snapshot=(last && Object.hasOwn(last,signal.key)?last:rows.at(-2));
 drawInstrument(signal,snapshot?.[signal.key],view);
 chart.hidden=view!=='trend'||values.length<2;
 $('last').textContent=last?t('Last recorded · ','Última lectura · ')+displayValue(signal,snapshot?.[signal.key]):'';
 if(!chart.hidden){
  const ctx=chart.getContext('2d'),low=Math.min(...values)-1,high=Math.max(...values)+1;
  const start=time(samples[0]),span=Math.max(1,time(samples.at(-1))-start);
  chart.setAttribute('aria-label',signal.label+' · '+t('recent trend','tendencia reciente'));
  ctx.clearRect(0,0,640,180);ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--brand');ctx.lineWidth=4;ctx.beginPath();
  let previous=null;
  for(const row of rows){
   const value=row[signal.key];if(!Number.isFinite(value)){previous=null;continue}
   const at=time(row),x=8+(at-start)*624/span,y=170-(value-low)*160/(high-low);
   if(previous===null||at-previous>10000)ctx.moveTo(x,y);else ctx.lineTo(x,y);
   previous=at;
  }
  ctx.stroke();
 }
 $('electricalExport').disabled=!points.some(p=>voltageSources.some(s=>Number.isFinite(p[s.key])));
 $('download').disabled=!points.length;
 $('info').textContent=points.length?points.length+' · '+new Date(last.at).toLocaleString(locale)+(storageFailed?t(' · Storage unavailable. Export before leaving.',' · Almacenamiento no disponible. Exporta antes de salir.'):''):t('Your first vehicle response will appear here.','La primera respuesta del vehículo aparecerá aquí.');
}
$('series').onchange=archiveInfo;
$('graphView').onchange=()=>{
 try{localStorage.setItem('qs-graph-view',$('graphView').value)}catch{}
 archiveInfo();
};
function savePoints(){
 try{localStorage.setItem(storeKey,JSON.stringify(points));storageFailed=false}catch{storageFailed=true}
 archiveInfo();
}
let readinessRequested=false;
let reportSession=null;
function captureResult(section,lines){
 if(reportSession)reportSession[section]={at:new Date().toISOString(),lines};
}
$('report').onclick=()=>{
 if(!reportSession?.point)return;
 const p=reportSession.point;
 const lines=['Quick Scan · '+t('Live scan report','Informe de escaneo en vivo'),t('Test profile','Perfil de prueba')+' · 2022 Ford Explorer ST-Line RWD','Veepeak OBDCheck BLE',
 t('Session started','Inicio de sesión')+' · '+new Date(p.session).toISOString(),''];
 for(const signal of signals){
  lines.push(signal.label+' · '+displayValue(signal,p[signal.key])+' · '+(p[signal.key+'At']||(signal.key==='c'?p.at:'—')));
 }
 for(const [key,title] of [['ready',labels.readyTitle],['codes',labels.codeTitle],['freeze',labels.freezeTitle]]){
  const result=reportSession[key];lines.push('',title,result?.at||t('Not checked this session','Sin consultar en esta sesión'),...(result?.lines||[]));
 }
 presentExport('Quick-Scan-'+p.at.replace(/[:.]/g,'-')+'.txt',lines.join('\n'),'text/plain');
};
$('ready').onclick=()=>{
 if(!active||$('ready').disabled)return;
 captureResult('ready',[t('Awaiting result','Esperando el resultado')]);readinessRequested=true;$('ready').disabled=true;$('readyList').replaceChildren();
 $('readyStatus').textContent=t('Waiting for the current readings…','Esperando las lecturas actuales…');
};
function showReadiness(reports){
 $('readyList').replaceChildren();
 $('readyStatus').textContent=reports?new Date().toLocaleTimeString(locale):t('No valid readiness response','Sin respuesta válida de los monitores');
 for(const [index,report] of (reports||[]).entries()){
  const summary=document.createElement('p');
  const supported=report.monitors.filter(m=>m.state!=='unsupported');
  summary.textContent=(reports.length>1?t('Response ','Respuesta ')+(index+1)+' · ':'')+supported.filter(m=>m.state==='complete').length+'/'+supported.length+' '+t('supported monitors complete','monitores compatibles completos')+' · '+t('Check-engine light','Luz de avería')+' '+(report.mil?t('on','encendida'):t('off','apagada'));
  const list=document.createElement('ul');
  for(const {name,state} of report.monitors){
   const [en,sp=en]=name.split('|');const item=document.createElement('li');
   item.textContent=t(en,sp)+' · '+({unsupported:t('Unsupported','No compatible'),complete:t('Complete','Completo'),incomplete:t('Incomplete','Incompleto')})[state];list.append(item);
  }
  $('readyList').append(summary,list);
 }
}
let freezeRequested=false;
function freezeResult(lines){
 $('freezeStatus').textContent=lines.join('\n');
 captureResult('freeze',lines);
}
function interruptFreeze(){
 if(freezeRequested)freezeResult([t('Read interrupted. Retry when connected.','Lectura interrumpida. Reintenta al conectar.')]);
 freezeRequested=false;$('freeze').disabled=true;
}
$('freeze').onclick=()=>{
 if(!active||$('freeze').disabled)return;
 freezeRequested=true;$('freeze').disabled=true;
 freezeResult([t('Waiting for current readings…','Esperando las lecturas actuales…')]);
};
function showFreeze(result){
 if(result.state==='empty')return freezeResult([t('Vehicle reports no snapshot in frame 0.','El vehículo indica que la trama 0 está vacía.')]);
 if(result.state==='unavailable')return freezeResult([t('No readable freeze-frame response. Snapshot status unknown.','Sin respuesta válida. Se desconoce si hay datos congelados.')]);
 const load={key:'load',label:t('Calculated engine load','Carga calculada del motor'),unit:'%'};
 const lines=[t('Triggering code','Código que originó la captura')+' · '+result.code];
 for(const signal of [load,...signals.filter(s=>!s.electrical)]){
  const value=result.values[signal.key];
  lines.push(signal.label+' · '+(Number.isFinite(value)?displayValue(signal,value):t('Unavailable','No disponible')));
 }
 freezeResult(lines);
 const link=document.createElement('a');link.href='./?code='+encodeURIComponent(result.code);link.textContent=t('Guided checks for ','Pruebas guiadas para ')+result.code;
 $('freezeStatus').append(document.createElement('br'),link);
}
function end(message){
 $('voltageAlert').textContent='';
 interruptFreeze();
 if(readinessRequested)captureResult('ready',[t('Read interrupted','Lectura interrumpida')]);
 if(scanRequested)captureResult('codes',[t('Read interrupted','Lectura interrumpida')]);
 if(readinessRequested)$('readyStatus').textContent=t('Read interrupted','Lectura interrumpida');
 readinessRequested=false;$('ready').disabled=true;
 ++generation;const old=active;active=null;old?.close();
 if(scanRequested)$('codeStatus').textContent=t('Code scan interrupted.','Lectura de códigos interrumpida.');
 scanRequested=false;$('scan').disabled=true;$('connect').disabled=true;$('stop').disabled=true;
 for(const s of signals)$(s.id).textContent='—';resetVoltage();
 $('status').textContent=message;
}
function showCodes(groups){
 const list=$('codeResults');list.replaceChildren();
 for(const {mode,codes} of groups){
  const section=document.createElement('section'),heading=document.createElement('h3');
  heading.textContent=modeLabels[mode];section.append(heading);
  if(Array.isArray(codes)&&codes.length){
   const ul=document.createElement('ul');
   for(const code of codes){const li=document.createElement('li'),link=document.createElement('a');link.href='./?code='+encodeURIComponent(code);link.textContent=code;li.append(link);ul.append(li)}
   section.append(ul);
  }else{
   const p=document.createElement('p');p.textContent=codes===null?t('No valid response','Sin respuesta válida'):t('No codes reported','Ningún código reportado');section.append(p);
  }
  list.append(section);
 }
}
$('scan').onclick=()=>{
 if(!active||$('scan').disabled)return;
 captureResult('codes',[t('Awaiting result','Esperando el resultado')]);scanRequested=true;$('scan').disabled=true;$('codeStatus').textContent=t('Queued after the current readings…','En espera de las lecturas actuales…');
};
$('stop').onclick=()=>end(disconnected);
$('connect').onclick=async()=>{
 $('freezeStatus').textContent='';$('readyStatus').textContent='';$('readyList').replaceChildren();const attempt=++generation;$('connect').disabled=true;$('codeResults').replaceChildren();$('codeStatus').textContent='';
 $('status').textContent=t('Select your adapter…','Selecciona el adaptador…');
 let stage='', lost=null, recoveries=0, commandName='';
 $('connectionDetail').textContent='';
 const names={chooser:t('Device selection','Selección del dispositivo'),gatt:t('Bluetooth connection','Conexión Bluetooth'),service:t('Adapter service','Servicio del adaptador'),channels:t('Bluetooth channels','Canales Bluetooth'),notify:t('Adapter notifications','Notificaciones del adaptador'),ecu:t('Vehicle response','Respuesta del vehículo')};
 function progress(key,number){if(key==='retry'){if(attempt===generation)$('status').textContent=t('Retrying connection · attempt ','Reintentando conexión · intento ')+number+'/3';return}stage=names[key]||key;if(attempt===generation)$('status').textContent=stage+'…'}
 function failure(err){
  const detail=[err?.name,err?.message??String(err??'')].filter(Boolean).join(' · ');
  const hint=stage===names.chooser?t('Check Bluetooth access for this browser in phone settings, then select VEEPEAK.','Revisa el permiso Bluetooth del navegador en Ajustes y selecciona VEEPEAK.'):t('Close other scanner apps and reconnect.','Cierra las otras apps de diagnóstico y vuelve a conectar.');
  return [stage,detail,hint].join(' · ');
 }
 try{
  let initialCoolant;
  const onLoss=error=>{lost=error};
  let adapter=await openAdapter(onLoss,progress,async link=>{
   for(const cmd of ['ATE0','ATL0','ATS0','ATH0','ATSP0']){
    progress(cmd);const reply=await link.command(cmd);if(attempt!==generation)return;
    if(!/\bOK\b/i.test(reply))throw Error(t('Adapter setup failed at ','Error de configuración en ')+cmd);
   }
   progress('ecu');
   initialCoolant=coolant(await link.command('0105',15000));
   if(initialCoolant===null)throw new DOMException(t('No coolant response. Check that the ignition is on.','Sin respuesta del refrigerante. Comprueba el contacto.'),'NetworkError');
  },()=>attempt===generation);
  if(attempt!==generation){adapter.close();return}
  active=adapter;$('stop').disabled=false;
  const session=Date.now();reportSession={};$('report').disabled=true;progress('ecu');
  while(attempt===generation){
   try{
    if(lost)throw lost;
    commandName='0105';
    const c=initialCoolant??coolant(await adapter.command('0105',15000));initialCoolant=null;if(attempt!==generation)return;
    const point={session,phase:$('voltagePhase').value,at:new Date().toISOString(),c};reportSession.point=point;$('report').disabled=false;points.push(point);if(points.length>3600)points.shift();
    $('reading').textContent=displayValue(signals[0],c);savePoints();
    $('status').textContent=c===null?t('Coolant unavailable · checking other sensors','Refrigerante no disponible · consultando otros sensores'):t('Engine computer responding · ','Computadora del motor conectada · ')+new Date().toLocaleTimeString(locale);
    $('freeze').disabled=freezeRequested;$('scan').disabled=scanRequested;$('ready').disabled=readinessRequested;
    for(const signal of signals.slice(1)){
     if(signal.electrical&&!$('monitorVoltage').checked){$(signal.id).textContent=states.disabled;continue}
     commandName=signal.cmd;let bytes='',raw;
     try{raw=await adapter.command(signal.cmd,10000,signal.electrical?buffer=>{bytes=buffer}:undefined)}
     catch(error){if(signal.electrical)logVoltage(signal.cmd,'failed',bytes,error);throw error}
     if(attempt!==generation)return;
     point[signal.key]=decodeSignal(signal.cmd,raw);
     point[signal.key+'At']=new Date().toISOString();const state=signal.electrical?voltageState(signal.cmd,raw):'measured';
     if(signal.electrical)logVoltage(signal.cmd,state,bytes);
     $(signal.id).textContent=signal.electrical&&!$('monitorVoltage').checked?states.disabled:states[state]||displayValue(signal,point[signal.key]);
    }
    savePoints();
    const lo=$('lowV').valueAsNumber,hi=$('highV').valueAsNumber;
    const alerts=voltageSources.filter(s=>Number.isFinite(point[s.key])&&(point[s.key]<lo||point[s.key]>hi));
    $('voltageAlert').textContent=lo>=hi?t('Set the lower limit below the upper limit.','El límite inferior debe ser menor que el superior.'):alerts.map(s=>s.label+' · '+t('outside selected range','fuera del intervalo seleccionado')).join(' · ');
    if(readinessRequested){
     commandName='0101';const raw=await adapter.command('0101',15000);if(attempt!==generation)return;
     showReadiness(readiness(raw));
     const rows=[...$('readyList').querySelectorAll('p,li')].map(el=>el.textContent);
     captureResult('ready',rows.length?rows:[t('No valid response','Sin respuesta válida')]);readinessRequested=false;$('ready').disabled=false;
    }
    if(scanRequested){
     $('codeStatus').textContent=t('Reading codes…','Leyendo códigos…');
     const groups=await scanCodes({command:(cmd,timeout)=>{commandName=cmd;return adapter.command(cmd,timeout)}});if(attempt!==generation)return;
     showCodes(groups);captureResult('codes',groups.map(g=>modeLabels[g.mode]+' · '+(g.codes===null?t('No valid response','Sin respuesta válida'):(g.codes.join(', ')||t('No codes reported','Ningún código reportado')))));$('codeStatus').textContent=t('Scan time · ','Hora del escaneo · ')+new Date().toLocaleTimeString(locale);
     scanRequested=false;$('scan').disabled=false;
    }
    if(freezeRequested){
     const result=await readFreeze((cmd,timeout)=>{commandName=cmd;return adapter.command(cmd,timeout)});
     if(attempt!==generation)return;
     showFreeze(result);freezeRequested=false;$('freeze').disabled=false;
    }
    commandName='';
    await new Promise(resolve=>setTimeout(resolve,2000));
   }catch(error){
    if(attempt!==generation)return;
    interruptFreeze();
    const cause=lost??error;
    const detail=[commandName,cause?.name,cause?.message??String(cause)].filter(Boolean).join(' · ');
    $('connectionDetail').textContent=t('Last interruption · ','Última interrupción · ')+detail;
    if((!lost&&!['TimeoutError','NetworkError'].includes(cause?.name))||recoveries>=3)throw cause;
    recoveries++;lost=null;adapter.close();
    for(const signal of signals)$(signal.id).textContent='—';resetVoltage();
    const failedSource=voltageSources.find(s=>s.cmd===commandName);if(failedSource&&$('monitorVoltage').checked)$(failedSource.id).textContent=states.failed;
    $('ready').disabled=true;$('scan').disabled=true;
    $('status').textContent=t('Reconnecting to Veepeak','Reconectando con Veepeak')+' · '+recoveries+'/3';
    await new Promise(resolve=>setTimeout(resolve,1000*recoveries));
    if(attempt!==generation)return;
    adapter=await adapter.reconnect();
    if(attempt!==generation){adapter.close();return}
    active=adapter;
   }
  }
 }catch(e){if(attempt===generation)end(failure(e))}
 finally{if(!active)$('connect').disabled=!navigator.bluetooth?.requestDevice}
};
window.addEventListener('pagehide',()=>{if($('connect').disabled && navigator.bluetooth?.requestDevice)end(disconnected)});
$('download').onclick=()=>{
 const columns=['session','received_utc','coolant_c','coolant_f','rpm','rpm_received_utc','speed_kmh','speed_mph','speed_received_utc','throttle_pct','throttle_received_utc','module_v','module_received_utc','adapter_v','adapter_received_utc','electrical_test_phase'];
 const lines=points.map(p=>[p.session,p.at,p.c,Number.isFinite(p.c)?(p.c*9/5+32).toFixed(1):'',p.rpm,p.rpmAt,p.kph,Number.isFinite(p.kph)?(p.kph/1.609344).toFixed(2):'',p.kphAt,Number.isFinite(p.throttle)?p.throttle.toFixed(2):'',p.throttleAt,p.moduleV,p.moduleVAt,p.adapterV,p.adapterVAt,p.phase].join(','));
 presentExport('quick-scan-live.csv',[columns.join(','),...lines].join('\r\n'),'text/csv');
};
if(!navigator.bluetooth?.requestDevice){
 $('connect').disabled=true;$('bluefy').hidden=false;$('status').textContent=t('Bluetooth access is unavailable in this browser. On iPhone, open this same page in Bluefy and sign in.','Este navegador no ofrece acceso Bluetooth. En iPhone, abre esta página en Bluefy e inicia sesión.');
}else $('status').textContent=t('Ready to connect','Listo para conectar');
archiveInfo();
