import { diagnose } from './diagnostics.js?v=16';
import { mountAssistant } from './assistant.js';

const words={
 en:{workspace:'Diagnostic workspace',heading:'Guided diagnosis',intro:'Enter a trouble code to find the first checks, supporting evidence, and a way to verify the repair.',recorder:'Open recorder demo',entry:'Code lookup',example:'Try Honda example',code:'Diagnostic trouble code',vehicle:'Vehicle details',year:'Model year',make:'Make',model:'Model',engine:'Engine',market:'Vehicle market',unspecified:'Select if known',usa:'United States',other:'Other market',vinOption:'Identify by VIN',vinHint:'Decode sends the VIN to NHTSA. Review the returned details before running the lookup.',decode:'Decode VIN',review:'Find diagnostic checks',casebook:'Saved cases',newcase:'Start a new case',empty:'Cases you save on this device will appear here.',checks:'Prioritized checks',verify:'Verify the repair',resources:'Sources and videos',notes:'Repair notes and follow-up',save:'Save case',report:'Export report',metric:'Metric',us:'US units',units:'Display units',light:'Light mode',dark:'Dark mode',toLight:'Use light mode',toDark:'Use dark mode',unidentified:'Vehicle unspecified',look:'Looking up VIN…',decoded:'Vehicle details filled in. Confirm the engine and vehicle market.',noDecode:'VIN lookup unavailable or incomplete. Enter the vehicle details manually.',badCode:'Enter a five-character diagnostic code, for example P0301.',badYear:'Enter a four-digit model year from 1981 onward, or leave it blank.',badVin:'Enter a 17-character VIN without I, O, or Q, or leave it blank.',saved:'Case saved on this device.',saveFail:'This browser could not save the case. Export the report to keep a copy.',why:'Why',next:'What to look for',vinPH:'17 characters',coverage:'Pilot codes',coverageList:'P0300–P0308, P0171, P0174, P0562, P0563',local:'Saved on this device',caseNotes:'Repair notes',cancelNew:'Start a new case and discard unsaved notes?',dirty:'Unsaved changes',attention:'Confirm the selected vehicle configuration.',draft:'Manual lookup',storageInfo:'Saves vehicle details, including any VIN you enter, in this browser.'},
 es:{workspace:'Espacio de diagnóstico',heading:'Diagnóstico guiado',intro:'Introduce un código de falla para ver qué revisar primero, consultar las fuentes y verificar la reparación.',recorder:'Abrir grabador de demostración',entry:'Buscar código',example:'Probar ejemplo Honda',code:'Código de diagnóstico',vehicle:'Datos del vehículo',year:'Año del modelo',make:'Marca',model:'Modelo',engine:'Motor',market:'Mercado del vehículo',unspecified:'Selecciona si lo conoces',usa:'Estados Unidos',other:'Otro mercado',vinOption:'Identificar por VIN',vinHint:'Al decodificar, se envía el VIN a NHTSA. Revisa los datos antes de buscar el código.',decode:'Decodificar VIN',review:'Ver comprobaciones',casebook:'Casos guardados',newcase:'Iniciar un caso',empty:'Aquí aparecerán los casos que guardes en este dispositivo.',checks:'Comprobaciones prioritarias',verify:'Verificar la reparación',resources:'Fuentes y videos',notes:'Notas de reparación y seguimiento',save:'Guardar caso',report:'Exportar informe',metric:'Métrico',us:'Unidades de EE. UU.',units:'Unidades de medida',light:'Modo claro',dark:'Modo oscuro',toLight:'Usar modo claro',toDark:'Usar modo oscuro',unidentified:'Vehículo sin identificar',look:'Consultando el VIN…',decoded:'Datos del vehículo recibidos. Confirma el motor y el mercado.',noDecode:'No se pudo identificar el vehículo por completo. Introduce los datos manualmente.',badCode:'Introduce un código de cinco caracteres, por ejemplo P0301.',badYear:'Introduce un año de cuatro cifras a partir de 1981 o déjalo en blanco.',badVin:'Introduce un VIN de 17 caracteres sin I, O ni Q, o deja el campo vacío.',saved:'Caso guardado en este dispositivo.',saveFail:'El navegador no pudo guardar el caso. Exporta el informe para conservarlo.',why:'Motivo',next:'Qué observar',vinPH:'17 caracteres',coverage:'Códigos del piloto',coverageList:'P0300–P0308, P0171, P0174, P0562, P0563',local:'Guardado en este dispositivo',caseNotes:'Notas de reparación',cancelNew:'¿Descartar las notas sin guardar y abrir otro caso?',dirty:'Cambios sin guardar',attention:'Confirma la configuración del vehículo.',draft:'Consulta manual',storageInfo:'Los datos del vehículo y el VIN introducido se guardan en este navegador.'}
};
const $=id=>document.getElementById(id);
function setting(key,fallback){try{return localStorage.getItem(key)??fallback}catch{return fallback}}
function put(key,value){try{localStorage.setItem(key,value);return true}catch{return false}}
let lang=setting('qs-lang','en')==='es'?'es':'en';
let units=setting('qs-units','metric')==='us'?'us':'metric';
let dark=setting('qs-theme','light')==='dark';
let active=null, guide=null, savedID=null, decodeSeq=0, noteDirty=false;
const labels=()=>words[lang];
const fields=['code','year','make','model','engine','vin','market'];
const fieldsValue=()=>Object.fromEntries(fields.map(k=>[k,['code','vin'].includes(k)?$(k).value.trim().toUpperCase():$(k).value.trim()]));
const vehicleName=v=>[v.year,v.make,v.model,v.engine].filter(Boolean).join(' ')||labels().unidentified;
function records(){try{const entries=JSON.parse(setting('qs-cases-v1','[]'));return Array.isArray(entries)?entries.filter(x=>x&&typeof x.id==='string'&&typeof x.input?.code==='string'):[]}catch{return []}}
function node(tag,value){const e=document.createElement(tag);e.textContent=value;return e}
function localize(){
 const l=labels();document.documentElement.lang=lang;document.documentElement.classList.toggle('dark',dark);
 $('liveLink').textContent=lang==='es'?'Escaneo en vivo':'Live vehicle scan';document.title='Quick Scan · '+l.heading;document.querySelectorAll('[data-t]').forEach(n=>n.textContent=l[n.dataset.t]);document.querySelectorAll('[data-aria]').forEach(n=>n.setAttribute('aria-label',l[n.dataset.aria]));
 $('lang').value=lang;$('units').value=units;$('theme').textContent=dark?l.dark:l.light;$('theme').setAttribute('aria-label',dark?l.toLight:l.toDark);$('theme').setAttribute('aria-pressed',dark);$('vin').placeholder=l.vinPH;
 $('coverage').textContent=l.coverage+' · '+l.coverageList;$('privacy').textContent=l.storageInfo;
 showCases();if(active)renderGuide(false);
}
function showCases(){
 const entries=records();$('count').textContent=entries.length;$('cases').replaceChildren();
 if(!entries.length){const p=node('p',labels().empty);p.className='muted';$('cases').append(p);return}
 for(const entry of entries){const b=node('button',entry.input.code+' · '+vehicleName(entry.input));b.className='caseButton';
 b.append(node('small',new Date(entry.time).toLocaleDateString(lang)));b.onclick=()=>{if(!canLeave())return;loadCase(entry.input,entry.id,entry.notes);};$('cases').append(b)}
}
function canLeave(){return !noteDirty||confirm(labels().cancelNew)}
function loadCase(data,id=null,notes=''){
 ++decodeSeq;$('decode').disabled=false;for(const k of fields)$(k).value=data[k]||'';savedID=id;$('notes').value=notes||'';noteDirty=false;$('saved').textContent='';$('vinStatus').textContent='';$('error').textContent='';
 active=fieldsValue();renderGuide(true);
}
function renderGuide(focus){
 const l=labels();guide=diagnose(active,lang);
 $('result').hidden=false;$('resultContext').textContent=vehicleName(active);$('resultCode').textContent=active.code;$('resultTitle').textContent=guide.title;
 $('match').textContent=guide.match;$('steps').replaceChildren();
 for(const step of guide.steps){const li=node('li','');li.append(node('strong',step.title),node('p',l.why+' · '+step.why),node('p',l.next+' · '+step.action));$('steps').append(li)}
 $('verifyText').textContent=guide.verification;$('resources').replaceChildren();
 for(const r of guide.resources){const a=node('a',r.label);a.className='resource';a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';$('resources').append(a)}
 mountAssistant($('ai'),{lang,code:active.code,guide});
 if(focus){$('result').focus();$('result').scrollIntoView({block:'start'})}
}
function check(v){
 const l=labels();if(!/^[PBCU][0-3][0-9A-F]{3}$/.test(v.code))return ['code',l.badCode];
 if(v.year&&(!/^\d{4}$/.test(v.year)||+v.year<1981||+v.year>new Date().getFullYear()+2))return ['year',l.badYear];
 if(v.vin&&!/^[A-HJ-NPR-Z0-9]{17}$/.test(v.vin))return ['vin',l.badVin];
}
function resetResult(){
 active=null;guide=null;$('result').hidden=true;$('saved').textContent='';$('error').textContent='';
}
$('lookup').addEventListener('input',()=>{++decodeSeq;$('decode').disabled=false;$('vinStatus').textContent='';resetResult()});
$('lookup').onsubmit=e=>{e.preventDefault();const v=fieldsValue();const err=check(v);
 if(err){$('error').textContent=err[1];if(err[0]==='vin')$('vin').closest('details').open=true;$(err[0]).focus();return}
 active=v;$('code').value=v.code;$('error').textContent='';renderGuide(true)};
$('decode').onclick=async()=>{
 const v=fieldsValue();if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(v.vin)){$('vinStatus').textContent=labels().badVin;return}
 const seq=++decodeSeq,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 $('decode').disabled=true;$('vinStatus').textContent=labels().look;
 try{
  const url=new URL('https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/'+v.vin);url.searchParams.set('format','json');
  const res=await fetch(url,{signal:controller.signal,referrerPolicy:'no-referrer'});if(!res.ok)throw Error();
  const data=(await res.json()).Results?.[0];if(!data||String(data.ErrorCode).trim()!=='0'||!data.Make||!data.Model||!data.ModelYear)throw Error();
  if(seq!==decodeSeq)return;resetResult();$('make').value=data.Make;$('model').value=data.Model;$('year').value=data.ModelYear;
  $('engine').value=[data.EngineModel,Number(data.DisplacementL)>0?Number(Number(data.DisplacementL).toFixed(2))+' L':''].filter(Boolean).join(' · ');$('vinStatus').textContent=labels().decoded;
 }catch{if(seq===decodeSeq)$('vinStatus').textContent=labels().noDecode}
 finally{clearTimeout(timer);if(seq===decodeSeq)$('decode').disabled=false}
};
$('example').onclick=()=>{if(canLeave())loadCase({code:'P0301',year:'2015',make:'Honda',model:'Fit',engine:'1.5 L',market:'US'})};
$('new').onclick=()=>{if(!canLeave())return;++decodeSeq;$('lookup').reset();$('decode').disabled=false;$('vinStatus').textContent='';resetResult();$('notes').value='';savedID=null;noteDirty=false;$('code').focus()};
$('lang').onchange=()=>{lang=$('lang').value;put('qs-lang',lang);$('saved').textContent='';$('vinStatus').textContent='';$('error').textContent='';localize()};
$('units').onchange=()=>{units=$('units').value;put('qs-units',units)};
$('theme').onclick=()=>{dark=!dark;put('qs-theme',dark?'dark':'light');document.documentElement.classList.toggle('dark',dark);$('theme').textContent=dark?labels().dark:labels().light;$('theme').setAttribute('aria-label',dark?labels().toLight:labels().toDark);$('theme').setAttribute('aria-pressed',dark)};
$('notes').oninput=()=>{noteDirty=true;$('saved').textContent=labels().dirty};
$('save').onclick=()=>{
 if(!active)return;const id=savedID||crypto.randomUUID(),entry={id,time:new Date().toISOString(),input:active,notes:$('notes').value};
 const ok=put('qs-cases-v1',JSON.stringify([entry,...records().filter(c=>c.id!==id)]));$('saved').textContent=ok?labels().saved:labels().saveFail;
 if(ok){savedID=id;noteDirty=false;showCases()}
};
$('report').onclick=()=>{
 if(!guide)return;const l=labels();const lines=['Quick Scan · '+l.draft,new Date().toLocaleString(lang),vehicleName(active),active.code+' · '+guide.title,guide.match,'',l.checks,...guide.steps.map((s,i)=>(i+1)+'. '+s.title+'\n'+s.why+'\n'+s.action),'',l.verify,guide.verification,'',l.resources,...guide.resources.map(r=>r.label+'\n'+r.url),'',l.caseNotes,$('notes').value];const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Quick-Scan-'+active.code+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
};
window.addEventListener('storage',e=>{if(e.key==='qs-cases-v1')showCases()});
localize();
// A live code carries no verified vehicle identity. Request the vehicle details
// separately before matching manufacturer guidance.
const scannedCode = new URLSearchParams(location.search).get('code');
if (scannedCode && /^[PBCU][0-3][0-9A-F]{3}$/.test(scannedCode)) {
 loadCase({code:scannedCode});
}
