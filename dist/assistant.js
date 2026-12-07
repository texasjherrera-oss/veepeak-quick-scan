const HF_MODEL = 'Qwen/Qwen3-32B';
const HF_URL = 'https://router.huggingface.co/v1/chat/completions';
const mounted = new WeakMap();

const text = {
  en: {
    title: 'AI explanation', intro: 'Prioritize the guide’s checks using an observation from your scan.', observations: 'What have you already observed?', options: ['No additional observations', 'Freeze frame and related codes already saved', 'Saved scan includes other cylinder misfire codes', 'Saved scan includes lean codes on both banks'], base: 'Guide order', original: 'With no additional observation, the original guide order applies.', done: 'The fault snapshot is already saved; review it alongside the remaining checks.', first: 'Your saved scan allows you to start with this follow-up check.', next: 'Continue with the guide’s remaining check.', companion: 'The related codes in your saved scan make this comparison relevant.', weak: 'The model did not return a supported ordering. Continue with the original guide above.', verify: 'Verify the repair',
    local: 'Explain on this device', localHint: 'Uses the browser’s built-in model. The browser may offer a model download.',
    cloud: 'Use hosted Qwen', token: 'Hugging Face inference token',
    consent: 'Send this code, selected observation, and guide to Hugging Face and its inference provider. Your provider account may be charged. The token is discarded after submission. Your VIN and repair notes stay here.',
    submit: 'Send to Qwen', settings: 'Manage inference tokens on Hugging Face',
    needToken: 'Enter a Hugging Face token with inference-provider access.',
    missing: 'The pilot needs a supported code with a diagnostic guide.',
    progress: 'Preparing your explanation…', success: 'AI explanation', localSource: 'On-device model', cloudSource: 'Hosted Qwen',
    unavailable: 'On-device AI is unavailable in this browser. You can use hosted Qwen or continue with the checks above.',
    error: 'The model could not complete this request. The checks above are available.',
    auth: 'The provider did not accept the token. Check its inference-provider permission.',
    quota: 'The provider account needs inference credit, or has reached its usage limit.',
    busy: 'The provider is busy. Try again later.', timeout: 'The request timed out. You can retry.',
    network: 'The inference provider could not be reached. Check your connection or use the checks above.',
    foot: 'Use the linked service information to confirm vehicle-specific details.'
  },
  es: {
    title: 'Explicación con IA', intro: 'Ordena las comprobaciones de la guía según una observación del escaneo.', observations: '¿Qué has observado ya?', options: ['Sin observaciones adicionales', 'Ya guardé el cuadro congelado y los códigos relacionados', 'El escaneo guardado incluye fallas en otros cilindros', 'El escaneo guardado incluye códigos de mezcla pobre en ambos bancos'], base: 'Orden de la guía', original: 'Sin observaciones adicionales, se mantiene el orden de la guía.', done: 'Ya guardaste los datos de la falla. Consúltalos al revisar las demás comprobaciones.', first: 'Con el escaneo guardado puedes empezar por esta comprobación.', next: 'Continúa con la siguiente comprobación de la guía.', companion: 'Los códigos relacionados del escaneo permiten esta comparación.', weak: 'El modelo no devolvió un orden compatible. Sigue el orden original de la guía.', verify: 'Verificar la reparación',
    local: 'Explicar en este dispositivo', localHint: 'Usa el modelo integrado del navegador. Es posible que el navegador ofrezca descargar el modelo.',
    cloud: 'Usar Qwen en la nube', token: 'Token de inferencia de Hugging Face',
    consent: 'Envía este código, la observación seleccionada y su guía a Hugging Face y a su proveedor de inferencia. Puede haber cargos en tu cuenta. El token se descarta tras el envío. Tu VIN y tus notas de reparación permanecen aquí.',
    submit: 'Enviar a Qwen', settings: 'Administrar tokens de inferencia en Hugging Face',
    needToken: 'Introduce un token de Hugging Face con permiso de inferencia.',
    missing: 'El piloto requiere un código compatible que tenga una guía de diagnóstico.',
    progress: 'Preparando la explicación…', success: 'Explicación con IA', localSource: 'Modelo en el dispositivo', cloudSource: 'Qwen en la nube',
    unavailable: 'La IA local no está disponible en este navegador. Puedes usar Qwen en la nube o seguir las comprobaciones anteriores.',
    error: 'El modelo no pudo completar esta solicitud. Las comprobaciones anteriores siguen disponibles.',
    auth: 'El proveedor no aceptó el token. Comprueba el permiso de inferencia.',
    quota: 'La cuenta necesita crédito de inferencia o ha alcanzado su límite de uso.',
    busy: 'El proveedor está ocupado. Inténtalo más tarde.', timeout: 'Se agotó el tiempo de espera. Puedes volver a intentarlo.',
    network: 'No se pudo contactar con el proveedor de inferencia. Comprueba la conexión o consulta la guía anterior.',
    foot: 'Consulta la información de servicio enlazada para confirmar los detalles del vehículo.'
  }
};

function element(tag, content) {
  const item = document.createElement(tag);
  if (content !== undefined) item.textContent = content;
  return item;
}

// The model only sees editorial guide fields. Drop identifiers defensively even
// if a future guide includes the VIN in a display string.
function evidence(code, guide, observation) {
  const clean = value => String(value ?? '').replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi, '[VIN]').slice(0, 1200);
  return JSON.stringify({
    code: /^[PBCU][0-3][0-9A-F]{3}$/i.test(code) ? code.toUpperCase() : '',
    definition: clean(guide.title),
    observation,
    checks: guide.steps.slice(0, 3).map((s, index) => ({
      id: index + 1, check: clean(s.title), reason: clean(s.why), observation: clean(s.action)
    })),
    verification: clean(guide.verification)
  });
}

function instruction(lang) {
  return 'Prioritize existing checks from the supplied diagnostic guide using the single observation. The guide is in ' +
    (lang === 'es' ? 'Spanish' : 'English') + '. Return JSON only: {"order":[{"id":1,"reason":"guide"},...]}. ' +
    'Include every existing check ID exactly once. Each reason must be one of guide, completed, followup, remaining, companion. ' +
    'With observation none, preserve original order and mark all guide. ' +
    'With a saved snapshot, order relevant follow-up checks first; put the already saved snapshot (ID 1) last and mark completed. ' +
    'For saved-and-related-cylinder-codes or saved-and-both-banks, use companion only for ID 2 when it compares cylinders or bank trims. ' +
    'Use followup for the first outstanding check or remaining for a later check. Preserve bulletin eligibility constraints. Do not output extra keys or any other text. /no_think';
}

async function hostedExplanation(token, payload, lang, signal, labels) {
  let response;
  try {
    response = await fetch(HF_URL, {
      method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', cache: 'no-store', signal,
      headers: {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: JSON.stringify({model: HF_MODEL, temperature: 0.2, max_tokens: 650,
        messages: [{role: 'system', content: instruction(lang)}, {role: 'user', content: payload}]})
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error(labels.network);
  }
  if (!response.ok) {
    const status = response.status;
    throw new Error(status === 401 || status === 403 ? labels.auth :
      status === 402 ? labels.quota : status === 429 || status === 503 ? labels.busy : labels.error);
  }
  const reply = (await response.json()).choices?.[0]?.message?.content;
  if (typeof reply !== 'string') throw new Error(labels.error);
  return reply;
}

async function localExplanation(payload, lang, signal, labels) {
  const api = globalThis.LanguageModel;
  const options = {
    expectedInputs: [{type: 'text', languages: lang === 'es' ? ['en', 'es'] : ['en']}],
    expectedOutputs: [{type: 'text', languages: [lang]}],
    initialPrompts: [{role: 'system', content: instruction(lang)}], signal
  };
  if (!api || await api.availability(options) === 'unavailable') throw new Error(labels.unavailable);
  const session = await api.create(options);
  try { return await session.prompt(payload, {signal}); }
  finally { session.destroy(); }
}

// Only the order and the reason keys come from inference. All displayed
// procedures and verification instructions come from the sourced guide.
function validateOrder(raw, guide, observation, labels) {
  const trimmed = raw.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim()
    .replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
  let parsed;
  try { parsed = JSON.parse(trimmed); } catch { throw new Error(labels.weak); }
  const order = parsed?.order;
  const count = guide.steps.length;
  if (Object.keys(parsed || {}).length !== 1 || !Array.isArray(order) || order.length !== count ||
      new Set(order.map(x => x?.id)).size !== count) throw new Error(labels.weak);
  for (const [index, item] of order.entries()) {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 2 ||
        !Number.isInteger(item.id) || item.id < 1 || item.id > count) throw new Error(labels.weak);
    if (observation === 'none') {
      if (item.id !== index + 1 || item.reason !== 'guide') throw new Error(labels.weak);
    } else if (item.id === 1) {
      if (index !== count - 1 || item.reason !== 'completed') throw new Error(labels.weak);
    } else {
      const companion = item.id === 2 && observation.startsWith('saved-and-');
      const ordinary = index === 0 ? 'followup' : 'remaining';
      if (item.reason !== ordinary && !(companion && item.reason === 'companion')) throw new Error(labels.weak);
    }
  }
  return order;
}

export function mountAssistant(container, {lang, code, guide}) {
  mounted.get(container)?.abort();
  const lifetime = new AbortController();
  mounted.set(container, lifetime);
  container.replaceChildren();
  const labels = text[lang] ?? text.en;
  const panel = element('details');
  panel.className = 'ai-panel';
  panel.append(element('summary', labels.title));
  container.append(panel);
  if (!guide.supported || !guide.steps?.length) {
    panel.append(element('p', labels.missing));
    return;
  }

  const local = element('button', labels.local);
  local.type = 'button';
  const hosted = element('details');
  hosted.append(element('summary', labels.cloud));
  const form = element('form');
  const field = element('label', labels.token);
  const tokenField = element('input');
  tokenField.type = 'password';
  tokenField.autocomplete = 'off';
  tokenField.spellcheck = false;
  tokenField.maxLength = 256;
  field.append(tokenField);
  const submit = element('button', labels.submit);
  submit.type = 'submit';
  const help = element('a', labels.settings);
  help.href = 'https://huggingface.co/settings/tokens';
  help.target = '_blank';
  help.rel = 'noopener noreferrer';
  form.append(field, element('p', labels.consent), submit, element('p'));
  form.lastChild.append(help);
  hosted.append(form);

  const status = element('p');
  status.setAttribute('role', 'status');
  const answer = element('div');
  const fieldObservation = element('label', labels.observations);
  const observation = element('select');
  const variants = [['none', 0], ['saved', 1]];
  // The second check is a comparison for general misfire and lean guides.
  // Vehicle-specific Honda guides can use that position for service history.
  const secondTitle = guide.steps[1]?.title ?? '';
  if (/cylinder|cilindro/i.test(secondTitle)) variants.push(['saved-and-related-cylinder-codes', 2]);
  if (/fuel trims|ajustes de combustible/i.test(secondTitle)) variants.push(['saved-and-both-banks', 3]);
  for (const [value, i] of variants) {
    const option = element('option', labels.options[i]);
    option.value = value;
    observation.append(option);
  }
  observation.onchange = () => { answer.replaceChildren(); status.textContent = ''; };
  fieldObservation.append(observation);
  panel.append(element('p', labels.intro), fieldObservation);
  if (globalThis.LanguageModel) panel.append(local, element('p', labels.localHint));
  panel.append(hosted, status, answer);

  async function run(useHosted) {
    if (submit.disabled) return;
    answer.replaceChildren();
    const token = useHosted ? tokenField.value.trim() : '';
    if (useHosted && !token) {
      status.textContent = labels.needToken;
      tokenField.focus();
      return;
    }
    tokenField.value = '';
    const request = new AbortController();
    const onUnmount = () => request.abort();
    lifetime.signal.addEventListener('abort', onUnmount, {once: true});
    const timeout = setTimeout(() => request.abort(), useHosted ? 60000 : 300000);
    const selected = observation.value || 'none';
    const payload = evidence(code, guide, selected);
    observation.disabled = local.disabled = submit.disabled = true;
    status.textContent = labels.progress;
    try {
      const raw = useHosted ? await hostedExplanation(token, payload, lang, request.signal, labels)
        : await localExplanation(payload, lang, request.signal, labels);
      const order = validateOrder(raw, guide, selected, labels);
      if (lifetime.signal.aborted) return;
      status.textContent = labels.success + ' · ' + (useHosted ? labels.cloudSource : labels.localSource);
      if (selected === 'none') answer.append(element('p', labels.original));
      const checks = element('ol');
      const reasons = {completed: labels.done, followup: labels.first, remaining: labels.next, companion: labels.companion};
      for (const {id, reason} of order) {
        const step = guide.steps[id - 1];
        const entry = element('li');
        entry.append(element('strong', step.title), element('p', step.why), element('p', step.action));
        if (reason !== 'guide') entry.append(element('small', reasons[reason]));
        checks.append(entry);
      }
      answer.append(checks, element('strong', labels.verify), element('p', guide.verification), element('p', guide.match));

    } catch (error) {
      if (!lifetime.signal.aborted) status.textContent = request.signal.aborted ? labels.timeout :
        Object.values(labels).includes(error.message) ? error.message : labels.error;
    } finally {
      clearTimeout(timeout);
      lifetime.signal.removeEventListener('abort', onUnmount);
      observation.disabled = local.disabled = submit.disabled = false;
    }
  }
  local.onclick = () => run(false);
  form.onsubmit = event => { event.preventDefault(); return run(true); };
}
