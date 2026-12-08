// Reference records are intentionally narrow. Market and VIN filters apply only to
// American Honda documents. A public bulletin match never establishes coverage.
const hondaPdf = 'https://static.nhtsa.gov/odi/tsbs/2022/';
const archiveNotice = hondaPdf + 'MC-10208155-0001.pdf';
const injectorBulletin = hondaPdf + 'MC-10208198-0001.pdf';
const carbonBulletin = hondaPdf + 'MC-10215233-0001.pdf';
const chart = 'https://repairpal.com/obd-ii-code-chart';
const leanGuide = 'https://repairpal.com/obd-ii-code-p0171-and-p0174';
const clean = value => String(value ?? '').trim();
const locale = lang => (en, es) => lang === 'es' ? es : en;

export const supportedCodes = ['P0300','P0301','P0302','P0303','P0304','P0305','P0306','P0307','P0308','P0171','P0174','P0562','P0563'];

// US VIN check digit as specified in 49 CFR 565.15.
export function validUSVin(vin) {
  vin = clean(vin).toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return false;
  const letters = { A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,J:1,K:2,L:3,M:4,N:5,P:7,R:9,S:2,T:3,U:4,V:5,W:6,X:7,Y:8,Z:9 };
  const weights = [8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2];
  const sum = Array.from(vin).reduce((total, c, i) => total + weights[i] * (letters[c] ?? Number(c)), 0);
  return vin[8] === (sum % 11 === 10 ? 'X' : String(sum % 11));
}

function fitRange2016(vin) {
  const sequence = Number(vin.slice(-6));
  if (!/^\d{6}$/.test(vin.slice(-6))) return 'unknown';
  if (vin.startsWith('3HG') && vin.slice(9,11) === 'GM') {
    if (sequence > 704625) return 'late';
    if (sequence >= 700001) return 'early';
  }
  if (vin.startsWith('JHM') && vin.slice(9,11) === 'GX') {
    if (sequence > 26880) return 'late';
    if (sequence >= 1) return 'early';
  }
  return 'unknown';
}

function hondaMatch(input, code, t) {
  const model = clean(input.model).toLowerCase(), make = clean(input.make).toLowerCase();
  const year = Number(input.year), isMisfire = /^P030[0-4]$/.test(code);
  if (make !== 'honda' || model !== 'fit' || year < 2015 || year > 2020 || (!isMisfire && code !== 'P0171')) return null;
  const note = match => ({match, resources:[], priority:null});
  if (input.market !== 'US') return note(t('U.S. Fit bulletins require a confirmed U.S.-market vehicle.','Los boletines del Fit de EE. UU. requieren confirmar que el vehículo se vendió para ese mercado.'));
  const vin = clean(input.vin).toUpperCase();
  const engine = clean(input.engine);
  const litres = engine.match(/(\d(?:[.,]\d+)?)\s*(?:l\b|lit)/i);
  const yearCode = 'FGHJKL'[year-2015];
  if ((litres && Math.abs(Number(litres[1].replace(',','.')) - 1.5) > 0.06) || /diesel|diésel|hybrid|híbrido|electric/i.test(engine)) {
    return note(t('Confirm the engine and market before using U.S. Fit service information.','Confirma el motor y el mercado antes de usar la información del Fit de EE. UU.'));
  }
  if (vin && (!validUSVin(vin) || !/^(3HG|JHM)GK5/.test(vin) || vin[9] !== yearCode)) {
    return note(t('Check the VIN against the entered Honda Fit and model year. Vehicle bulletin matches are paused.','Verifica que el VIN corresponda al Honda Fit y al año ingresados para consultar los boletines específicos.'));
  }
  const range = year === 2016 && vin ? fitRange2016(vin) : '';
  const carbon = isMisfire && (year >= 2017 || range === 'late');
  const resources = [];
  const link = (label, url, kind) => resources.push({label,url,kind});
  if (carbon) {
    link(t('Honda 21-007 v6 · misfire and intake deposits (English PDF)','Honda 21-007 v6 · fallas de encendido y depósitos en la admisión (PDF en inglés)'), carbonBulletin, 'bulletin');
  }
  if (year <= 2016) {
    link(t('Honda 22-002 · dealer VIN check required (English PDF)','Honda 22-002 · el concesionario debe consultar el VIN (PDF en inglés)'), injectorBulletin, 'candidate');
    if (isMisfire && (year === 2015 || range === 'early')) {
      link(t('Historical note · Honda replaced 16-034 with 22-002','Nota histórica · Honda sustituyó el boletín 16-034 por el 22-002'), archiveNotice, 'history');
    }
  }
  if (!resources.length) return null;
  if (carbon) return {
    match: year === 2016 ? t('Entered model and VIN fall within Honda 21-007 v6. A technician must confirm the cause.','El modelo y el VIN ingresados coinciden con el boletín Honda 21-007 v6. Un técnico debe confirmar la causa.') : t('Entered model year matches Honda 21-007 v6, which lists all trims and VINs for this year.','El año ingresado coincide con Honda 21-007 v6, que incluye todas las versiones y VIN de ese año.'),
    priority: {
      title:t('Check Honda’s misfire bulletin','Consulta el boletín Honda sobre fallas de encendido'),
      why:t('Honda describes a possible intake-deposit issue for this group of Fits.','Honda describe una posible acumulación de depósitos en la admisión de estos Fit.'),
      action:t('Give the code and bulletin 21-007 to your technician. Ask whether the procedure was already performed, since a recurring fault follows a different diagnostic path.','Comparte el código y el boletín 21-007 con el técnico. Pregunta si ya se realizó el procedimiento, porque una falla recurrente requiere otro proceso de diagnóstico.')
    }, resources
  };
  let match = t('Honda 22-002 is a candidate. Only Honda can verify eligibility with its VIN status system.','Honda 22-002 es una referencia posible. Solo Honda puede confirmar la elegibilidad en su sistema de consulta por VIN.');
  if (year === 2016 && !vin && isMisfire) match += ' ' + t('Add the 17-character VIN to check the separate 21-007 production range.','Ingresa el VIN de 17 caracteres para consultar el intervalo de producción del boletín 21-007.');
  return { match, resources, priority:{
    title:t('Check the vehicle’s Honda service history','Consulta el historial de servicio Honda'),
    why:t('Honda issued bulletin 22-002 for certain 2015–16 Fits with this code. The VIN status and diagnostic findings determine the next step.','Honda publicó el boletín 22-002 para ciertos Fit 2015–16 con este código. El estado del VIN y el diagnóstico determinan el siguiente paso.'),
    action:t('Ask a Honda dealer to check bulletin 22-002 against the VIN and repair history before authorizing injector work.','Pide al concesionario Honda que revise el VIN y las reparaciones previas para el boletín 22-002 antes de autorizar trabajos en los inyectores.')
  }};
}

function evidenceStep(t) {
  return {
    title:t('Save the fault snapshot','Guarda los datos del momento de la falla'),
    why:t('Engine speed, load and coolant temperature help identify when the fault occurred.','Las revoluciones, la carga y la temperatura del refrigerante ayudan a identificar cuándo ocurrió la falla.'),
    action:t('Before clearing anything, record available freeze-frame values, all companion codes and whether each code is pending or confirmed.','Antes de borrar datos, guarda los valores disponibles del cuadro congelado, los códigos relacionados y su estado pendiente o confirmado.')
  };
}

function misfireSteps(code, t) {
  const specific = code !== 'P0300';
  return [
    evidenceStep(t),
    {
      title:t('Identify the affected cylinders','Identifica los cilindros afectados'),
      why:specific ? t('A cylinder number narrows the search. Ignition, fuel delivery and compression can each affect that cylinder.','El número de cilindro reduce la búsqueda. La chispa, el suministro de combustible y la compresión pueden afectar a ese cilindro.') : t('A random or multiple-cylinder code may accompany more specific cylinder codes.','Un código de fallas aleatorias o múltiples puede aparecer junto con códigos de cilindros concretos.'),
      action:t('Compare companion misfire codes and available cylinder counters with the engine’s cylinder layout. Record whether one cylinder or several are affected.','Compara los códigos relacionados y los contadores disponibles con el diagrama de cilindros del motor. Anota si la falla afecta a uno o a varios.')
    },
    {
      title:t('Separate ignition, fuel and mechanical causes','Distingue entre chispa, combustible y compresión'),
      why:t('A misfire code alone cannot identify the failed part.','El código por sí solo no identifica la pieza averiada.'),
      action:t('Ask the technician to test ignition, injector operation and compression as appropriate to the engine, then record which test isolated the fault.','Pide al técnico que compruebe el encendido, el funcionamiento del inyector y la compresión según el motor. Anota qué prueba identificó la falla.')
    }
  ];
}

function leanSteps(t) {
  return [evidenceStep(t),{
    title:t('Compare fuel trims across banks and loads','Compara los ajustes de combustible por banco y carga'),
    why:t('A lean reading on one bank can have a different cause from a lean reading on both banks.','Una lectura de mezcla pobre en un banco puede tener una causa distinta a la de dos bancos afectados.'),
    action:t('Use available recordings to compare short- and long-term trims at idle and under load. Note whether the correction appears on one bank or both.','En las grabaciones disponibles compara los ajustes de corto y largo plazo en ralentí y bajo carga. Anota si la corrección aparece en uno o en ambos bancos.')
  },{
    title:t('Choose the next test from the pattern','Elige la siguiente prueba según el patrón'),
    why:t('Air entering downstream of the air meter and inadequate fuel delivery can both cause a positive fuel correction.','Una entrada de aire después del medidor y un suministro insuficiente de combustible pueden provocar una corrección positiva.'),
    action:t('If the correction is greatest at idle, ask about an intake leak test. If it persists under load, ask for the manufacturer’s air-metering and fuel-delivery checks.','Si la corrección es mayor en ralentí, solicita una prueba de fugas de admisión. Si persiste bajo carga, solicita las pruebas de medición de aire y suministro de combustible indicadas por el fabricante.')
  }];
}

export function diagnose(input = {}, lang = 'en') {
  const t = locale(lang);
  const code = clean(input.code).toUpperCase();
  const supported = supportedCodes.includes(code);
  const misfire = /^P030[0-8]$/.test(code);
  const query = [code, input.year, input.make, input.model, input.engine, t('diagnosis','diagnóstico en español')].map(clean).filter(Boolean).join(' ');
  const searches = [
    {kind:'search',label:t('Search YouTube for this issue','Buscar este problema en YouTube'),url:'https://www.youtube.com/results?search_query='+encodeURIComponent(query)},
    {kind:'search',label:t('Search manufacturer communications by vehicle · NHTSA (U.S.)','Buscar avisos del fabricante por vehículo · NHTSA (EE. UU.)'),url:'https://www.nhtsa.gov/recalls'}
  ];
  if(code==='P0562'||code==='P0563'){
    const low=code==='P0562';
    return {supported:true,title:low?t('System voltage low','Voltaje del sistema bajo'):t('System voltage high','Voltaje del sistema alto'),
      match:t('General electrical checks. Confirm the voltage limits for this vehicle and operating condition in its service manual.','Pruebas eléctricas generales. Confirma los límites para este vehículo y condición en su manual de servicio.'),
      steps:[
        {title:t('Save the fault conditions','Guarda las condiciones de la falla'),why:t('A later reading can differ from the conditions when the code was stored.','Una lectura posterior puede diferir de las condiciones al registrarse el código.'),action:t('Save the code status and available freeze frame. Note RPM, load and whether the fault followed a start.','Guarda el estado del código y los datos congelados disponibles. Anota las rpm, la carga y si ocurrió después del arranque.')},
        {title:t('Compare both voltage sources','Compara ambas fuentes de voltaje'),why:t('The control module and adapter report from different measurement points.','El módulo y el adaptador informan desde puntos de medición distintos.'),action:t('In the electrical report, compare readings from the same phase and RPM range. Record which source changed and whether it recovered.','En el informe eléctrico compara lecturas de la misma fase e intervalo de rpm. Anota qué fuente cambió y si se recuperó.')},
        {title:low?t('Confirm the low reading','Confirma la lectura baja'):t('Confirm the high reading','Confirma la lectura alta'),why:t('Voltage data alone cannot identify the faulty component.','El voltaje por sí solo no identifica el componente defectuoso.'),action:low?t('Ask for a battery-terminal measurement under the recorded load, then battery condition and supply/ground voltage-drop checks.','Solicita una medición en los bornes con la carga registrada y pruebas de batería y caída de tensión en alimentación y masa.'):t('Ask for an independent battery-terminal measurement and a comparison of generator command, sensed voltage and actual voltage using vehicle-specific service data.','Solicita una medición independiente en los bornes y compara la orden del generador, el voltaje detectado y el real con los datos de servicio del vehículo.')}
      ],verification:t('After a confirmed repair, compare a repeat scan under similar conditions and check for recurring codes.','Después de confirmar la reparación, repite el escaneo en condiciones similares y verifica si reaparece el código.'),
      resources:[{kind:'guide',label:t('Ford OBD summary · code definitions (HEV reference)','Resumen OBD Ford · definiciones (referencia HEV)'),url:'https://www.fordservicecontent.com/ford_content/catalog/motorcraft/OBDSM1402_HEV.pdf#page=175'},...searches]};
  }
  if (!supported) return {
    supported:false,title:t('Definition needs verification','La definición requiere verificación'),
    match:t('This code is outside the pilot catalog. Confirm the reporting module, code and vehicle in the manufacturer’s service information.','Este código está fuera del catálogo piloto. Confirma el módulo, el código y el vehículo en la información de servicio del fabricante.'),
    steps:[],verification:t('Save the vehicle and code for follow-up.','Guarda el vehículo y el código para dar seguimiento.'),
    resources:searches
  };
  let title;
  if (code === 'P0300') title=t('Random or multiple-cylinder misfire','Falla de encendido aleatoria o en varios cilindros');
  else if (misfire) title=t('Cylinder '+code.at(-1)+' misfire','Falla de encendido en el cilindro '+code.at(-1));
  else {
    const bank = code === 'P0174' ? 2 : 1;
    title=t('Lean mixture on bank '+bank,'Mezcla pobre en el banco '+bank);
  }
  const vehicle = hondaMatch(input,code,t);
  const steps = misfire ? misfireSteps(code,t) : leanSteps(t);
  if (vehicle?.priority) steps.splice(1,1,vehicle.priority);
  const video = misfire ? t('zQXeMqlBagI','XIxP6NDcDxc') : t('9gJoH5_Thaw','DN4TCwl2x44');
  const general = {kind:'guide',label:misfire ? t('Diagnostic code definitions · RepairPal','Definiciones de códigos · RepairPal (inglés)') : t('Understanding lean codes · RepairPal','Cómo interpretar los códigos de mezcla pobre · RepairPal (inglés)'),url:misfire?chart:leanGuide};
  return {
    supported:true,title,steps,
    match:vehicle?.match ?? t('General guidance for this code. No vehicle-specific bulletin has been matched in the pilot catalog.','Orientación general para este código. El catálogo piloto no identificó un boletín específico para el vehículo.'),
    verification:t('After a confirmed repair, save a follow-up scan. Compare symptoms and pending or confirmed codes under comparable conditions once the relevant monitor has run.','Después de confirmar la reparación, guarda un nuevo escaneo. Compara los síntomas y códigos pendientes o confirmados en condiciones similares una vez completado el monitor correspondiente.'),
    resources:[...(vehicle?.resources ?? []),general,{kind:'video',label:misfire?t('Misfire diagnosis · ScannerDanner (general video)','Diagnóstico de fallas de encendido · YC Automotriz (video general)'):t('Using fuel trims · ScannerDanner (general video)','Diagnóstico de mezcla pobre P0171/P0174 (video general)'),url:'https://www.youtube.com/watch?v='+video},...searches]
  };
}
