import {apiMessage} from '../services/apiMessage';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Mic, MicOff, X, RotateCcw, Send, Volume2, VolumeX, ShoppingBag, CheckCircle2, StopCircle } from 'lucide-react';
import api from '../services/api';
import { parseVoiceCommands, hasOrderIntent } from '../services/voiceCommands';
import { readEnglishMenuRequest, resolveEnglishMenuRequest } from '../services/englishMenuCommands';
import { getLocalDayParams, createIdempotencyKey } from '../services/localDay';

const money = value => `EGP ${Number(value || 0).toFixed(2)}`;

export function VoiceAssistant() {
  const navigate = useNavigate();
  const location = useLocation();
  const recognitionRef = useRef(null);
  const sessionRef = useRef(0);
  const finalSpeechRef = useRef('');
  const alternativesRef = useRef([]);
  const interimSpeechRef = useRef('');
  const executeRef = useRef(null);
  const busyRef = useRef(false);
  const cancelSpeechRef = useRef(false);
  const keepListeningRef = useRef(false);
  const retryTimerRef = useRef(null);
  const noSpeechCountRef = useRef(0);
  const speakingRef = useRef(false);
  const endedSessionsRef = useRef(new Set());
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(true); // silent by default: answers appear as text only; the speaker button turns voice replies on
  const catalogCacheRef = useRef({ time: 0, catalog: [], meals: [] });
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState('ar-EG');
  const uiAr = language !== 'en-US';
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [status, setStatus] = useState('Speak a clear command. It runs automatically after recognition ends. Orders still require confirmation.');
  const [busy, setBusy] = useState(false);
  const [pendingMeal, setPendingMeal] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [lastCommand, setLastCommand] = useState(null);
  const speechSupported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  // Warm the menu/ingredient cache when the panel opens so the first command does not wait for the network.
  useEffect(() => {
    if (!open || Date.now() - catalogCacheRef.current.time < 60000) return;
    Promise.all([api.get('/ingredients'), api.get('/meals')])
      .then(([ingredientResponse, mealResponse]) => { catalogCacheRef.current = { time: Date.now(), catalog: ingredientResponse.data, meals: mealResponse.data }; })
      .catch(() => { /* not signed in or offline: commands will retry */ });
  }, [open]);

  useEffect(() => () => {
    keepListeningRef.current = false;
    clearTimeout(retryTimerRef.current);
    try { recognitionRef.current?.abort(); } catch { /* already stopped */ }
    try { window.speechSynthesis?.cancel(); } catch { /* speech already stopped */ }
  }, []);

  function stopSpeaking() {
    try { window.speechSynthesis?.cancel(); } catch { /* speech already stopped */ }
    speakingRef.current = false;
    setSpeaking(false);
  }

  function speakResponse(message, lang = language) {
    if (muted || !message || !('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) return;
    stopSpeaking();
    const utterance = new SpeechSynthesisUtterance(message);
    speakingRef.current = true;
    setSpeaking(true);
    utterance.lang = lang;
    try { // prefer an installed voice that really matches the language (e.g. Arabic) when one exists
      const voices = window.speechSynthesis.getVoices?.() || [];
      const voice = voices.find(item => item.lang === lang) || voices.find(item => item.lang?.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
      if (voice) utterance.voice = voice;
    } catch { /* default voice */ }
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onstart = () => { speakingRef.current = true; setSpeaking(true); };
    utterance.onend = () => { speakingRef.current = false; setSpeaking(false); };
    utterance.onerror = () => { speakingRef.current = false; setSpeaking(false); };
    window.speechSynthesis.speak(utterance);
  }


  function summarizeProfileChanges(changes = {}) {
    const labels = { sex: 'gender', weight: 'weight', height: 'height', age: 'age', activity: 'activity level', goal: 'fitness goal', mealsPerDay: 'meals per day', healthConditions: 'health conditions' };
    const parts = [];
    for (const [key, value] of Object.entries(changes)) {
      if (key === 'healthConditionOperation' || key === 'allergiesOperation' || key === 'mealsPerDayDelta') continue;
      parts.push(`${labels[key] || key}: ${Array.isArray(value) ? value.join(', ') || 'none' : value}`);
    }
    if (changes.mealsPerDayDelta) parts.push(`meals per day: ${changes.mealsPerDayDelta > 0 ? 'increase by one' : 'decrease by one'}`);
    if (changes.allergiesOperation) parts.push(`${changes.allergiesOperation.action} allergy: ${changes.allergiesOperation.values.join(', ')}`);
    if (changes.healthConditionOperation) parts.push(`${changes.healthConditionOperation.action} health conditions: ${changes.healthConditionOperation.values.join(', ')}`);
    return parts.join(' · ');
  }

  async function applyProfileChanges(changes) {
    const { data } = await api.patch('/fitness-profile', changes);
    return data;
  }

  async function runConfirmedAction(action, responseLanguage = language) {
    if (!action) return;
    if (action.type === 'batch') {
      let profileResult = null;
      let resetResult = null;
      const completed = [];
      try {
        for (const item of action.actions || []) {
          if (item.type === 'profile-update') { profileResult = await applyProfileChanges(item.changes); completed.push('Fitness Profile'); }
          else if (item.type === 'reset-today') { resetResult = (await api.post('/nutrition/logs/reset-today', getLocalDayParams())).data; completed.push('today’s meal logs'); }
        }
      } catch (error) {
        if (completed.length) {
          window.dispatchEvent(new Event('fitnesso-data-changed'));
          setPendingAction(null);
          const partial = responseLanguage.startsWith('ar')
            ? `تم تنفيذ ${completed.join(' و')}، لكن باقي العملية لم تكتمل. ${apiMessage(error) || 'Please try again.'}`
            : `${completed.join(' and ')} was updated, but the remaining action failed. ${apiMessage(error) || 'Please try again.'}`;
          setStatus(partial);
          speakResponse(partial, responseLanguage);
          return;
        }
        throw error;
      }
      const message = responseLanguage.startsWith('ar')
        ? `تم تنفيذ التغييرات${profileResult ? ' وحفظ ملف اللياقة' : ''}${resetResult ? ` وتصفير ${resetResult.deletedCount || 0} من سجلات وجبات النهارده` : ''} بنجاح.`
        : `Changes completed${profileResult ? ' and your Fitness Profile was saved' : ''}${resetResult ? `; ${resetResult.deletedCount || 0} of today's meal logs were reset` : ''}.`;
      window.dispatchEvent(new Event('fitnesso-data-changed'));
      setPendingAction(null);
      setStatus(message);
      speakResponse(message, responseLanguage);
      return;
    }
    if (action.type === 'profile-update') {
      const data = await applyProfileChanges(action.changes);
      window.dispatchEvent(new Event('fitnesso-data-changed'));
      const partial = !data.calorieTarget;
      const message = responseLanguage.startsWith('ar')
        ? (partial ? 'تم حفظ التغيير. حساب السعرات يحتاج السن والطول والوزن.' : 'تم حفظ التغييرات في ملف اللياقة.')
        : (partial ? 'Changes saved. Add age, height, and weight to calculate nutrition targets.' : 'Your Fitness Profile was updated.');
      setPendingAction(null);
      setStatus(message);
      speakResponse(message, responseLanguage);
      return;
    }
    if (action.type === 'place-custom-order') {
      const result = await askBuilder('custom-order-place');
      if (!result?.ok) throw new Error(result?.message || 'The order was not placed.');
      const message = responseLanguage.startsWith('ar')
        ? `تم تسجيل طلب وجبتك رقم #${String(result.orderId).slice(-7).toUpperCase()} بإجمالي ${money(result.total)}. تقدري تتابعيه من طلباتي.`
        : `Your custom meal order #${String(result.orderId).slice(-7).toUpperCase()} was placed, total ${money(result.total)}. Track it in My Orders.`;
      setPendingAction(null);
      setStatus(message);
      speakResponse(message, responseLanguage);
      return;
    }
    if (action.type === 'place-order') {
      const c = action.customer || {};
      const { data } = await api.post('/orders', { name: c.name, phone: c.phone, address: c.address, notes: c.notes || '', paymentMethod: action.paymentMethod });
      if (!data?._id) throw new Error('The server did not confirm the order.');
      window.dispatchEvent(new Event('fitnesso-cart-changed'));
      window.dispatchEvent(new Event('fitnesso-data-changed'));
      const message = responseLanguage.startsWith('ar')
        ? `تم تسجيل الطلب رقم #${String(data._id).slice(-7).toUpperCase()} بإجمالي ${money(data.total)}. فتحتلك صفحة الطلب.`
        : `Order #${String(data._id).slice(-7).toUpperCase()} placed, total ${money(data.total)}. Opened the order page.`;
      setPendingAction(null);
      setStatus(message);
      speakResponse(message, responseLanguage);
      navigate(`/orders/${data._id}`);
      return;
    }
    if (action.type === 'reset-today') {
      const { data } = await api.post('/nutrition/logs/reset-today', getLocalDayParams());
      if (!data?.reset) throw new Error('The server did not confirm the reset.');
      window.dispatchEvent(new Event('fitnesso-data-changed'));
      const message = responseLanguage.startsWith('ar')
        ? `تم تصفير استهلاك اليوم. تم حذف ${data.deletedCount || 0} سجل وجبة، وتم تحديث المتبقي من السعرات.`
        : `Today's meal logs were reset. ${data.deletedCount || 0} meal log entries were removed and your remaining budget was refreshed.`;
      setPendingAction(null);
      setStatus(message);
      speakResponse(message, responseLanguage);
    }
  }

  // Voice ordering: build a summary from the real cart, then wait for an explicit confirmation.
  async function prepareVoiceOrder(command, text) {
    const ar = /[؀-ۿ]/.test(text);
    const [cartResponse, ordersResponse] = await Promise.all([api.get('/cart'), api.get('/orders', { params: { limit: 1 } }).catch(() => ({ data: [] }))]);
    const cart = cartResponse.data;
    const items = (cart?.items || []).filter(item => item.meal);
    const customItems = cart?.customItems || [];
    if (customItems.some(c => c.unavailable)) { navigate('/cart'); setStatus(ar ? 'في وجبة من عمايلك فيها مكون مش متاح. فتحتلك السلة: شيلي الوجبة دي أو اعمليها من جديد.' : 'One of your custom meals has an unavailable ingredient. I opened the bag: remove it or rebuild it.'); return; }
    if (!items.length && !customItems.length) {
      navigate('/menu');
      setStatus(ar ? 'السلة فاضية. فتحتلك المنيو: اختاري وجبة وقولي «ضيف للسلة» وبعدين «اطلب».' : 'Your cart is empty. I opened the Menu: pick a meal, then say “place my order”.');
      return;
    }
    const orders = ordersResponse.data;
    const customer = Array.isArray(orders) ? orders[0]?.customer : null;
    if (!customer?.name || !customer?.phone || !customer?.address) {
      navigate('/checkout');
      setStatus(ar ? 'فتحتلك صفحة الدفع. اكتبي بيانات التوصيل (الاسم والتليفون والعنوان) ودوسي Place my order، ومن الطلب الجاي هعمله بالصوت.' : 'I opened Checkout. Enter your delivery details once; next time voice ordering will reuse them.');
      return;
    }
    const subtotal = items.reduce((sum, item) => sum + Number(item.meal?.price || 0) * Number(item.quantity || 0), 0) + customItems.reduce((sum, c) => sum + Number(c.total || 0), 0);
    const total = subtotal + (subtotal >= 500 ? 0 : 35);
    const names = [...items.map(item => `${item.quantity}× ${item.meal?.name}`), ...customItems.map(c => `${c.name} (${ar ? 'وجبتك' : 'custom'})`)].join('، ');
    const paymentMethod = command.paymentMethod || 'Cash on Delivery';
    setPendingAction({ type: 'place-order', customer, paymentMethod, total, names, responseLanguage: ar ? 'ar-EG' : 'en-US' });
    setStatus(ar
      ? `الطلب: ${names}. الإجمالي ${money(total)} (شامل التوصيل). الدفع: ${paymentMethod === 'Cash on Delivery' ? 'كاش عند الاستلام' : 'دفع أونلاين تجريبي'}. العنوان: ${customer.address}. قولي «أيوه أكد» أو دوسي Confirm عشان أعمل الطلب، أو «لا» للإلغاء.`
      : `Order: ${names}. Total ${money(total)} incl. delivery. Payment: ${paymentMethod}. Deliver to: ${customer.address}. Say “yes, confirm” or press Confirm to place it, or “no” to cancel.`);
  }

  // Voice ordering of the meal built in Build a Meal: summary first, order only after an explicit confirmation.
  async function askBuilder(type, extra = {}) {
    // The page answers "got it" at once (ack). Without that, the page is not open. After it, a slow server
    // (for example a slow database link) gets up to 25 seconds, so a real result is never reported as "still loading".
    return new Promise(resolve => {
      let acked = false;
      const noPage = window.setTimeout(() => { if (!acked) resolve({ ok: false, message: 'The Build a Meal page is not open. Open Build a Meal and try again.' }); }, 2000);
      const tooSlow = window.setTimeout(() => resolve({ ok: false, message: 'The server is taking too long to answer. Check the server window, then look at your bag or orders before trying again.' }), 25000);
      const done = value => { window.clearTimeout(noPage); window.clearTimeout(tooSlow); resolve(value); };
      window.dispatchEvent(new CustomEvent('fitnesso-voice-command', { detail: { type, ...extra, ack: () => { acked = true; window.clearTimeout(noPage); }, resolve: done } }));
    });
  }

  async function prepareCustomOrder(text) {
    const ar = /[؀-ۿ]/.test(text);
    const result = await askBuilder('custom-order-prepare');
    if (result?.empty) { await prepareVoiceOrder({ paymentMethod: 'Cash on Delivery' }, text); return; }
    if (!result?.ok) { setStatus(result?.message || 'The meal is not ready to order.'); return; }
    setPendingAction({ type: 'place-custom-order', mealName: result.name, total: result.total, lines: result.lines, responseLanguage: ar ? 'ar-EG' : 'en-US' });
    setStatus(ar
      ? `هطلب وجبتك «${result.name}»: ${result.lines}. الإجمالي ${money(result.total)}، الدفع كاش عند الاستلام. قولي «أيوه أكد» أو دوسي Confirm، أو «لا» للإلغاء.`
      : `Ready to order your meal “${result.name}”: ${result.lines}. Total ${money(result.total)}, cash on delivery. Say “yes, confirm” or press Confirm, or “no” to cancel.`);
  }

  async function confirmPendingAction({ fromVoice = false } = {}) {
    if (!pendingAction) {
      setStatus('There is no pending action to confirm.');
      return;
    }
    if (!fromVoice && busyRef.current) return;
    const ownsBusy = !busyRef.current;
    if (ownsBusy) { busyRef.current = true; setBusy(true); }
    setStatus('Executing your confirmed action…');
    try {
      await runConfirmedAction(pendingAction, pendingAction.responseLanguage || language);
    } catch (error) {
      setStatus(apiMessage(error) || 'I could not complete that action. No success was recorded.');
    } finally {
      if (ownsBusy) { busyRef.current = false; setBusy(false); }
    }
  }

  function stopListening({ cancel = false } = {}) {
    keepListeningRef.current = false;
    clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
    sessionRef.current += 1;
    if (cancel) cancelSpeechRef.current = true;
    try { cancel ? recognitionRef.current?.abort() : recognitionRef.current?.stop(); } catch { /* already stopped */ }
    recognitionRef.current = null;
    setListening(false);
    if (!cancel) setStatus('Listening stopped. Press Start to speak again.');
  }

  function startListening({ retry = false, restart = false } = {}) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setStatus(uiAr ? 'المتصفح ده مش بيدعم الكلام. استخدمي Chrome أو Edge أو اكتبي الأمر.' : 'Speech recognition is not supported. Use text commands or Chrome/Edge.');
      return;
    }
    if (!restart) {
      clearTimeout(retryTimerRef.current);
      try { recognitionRef.current?.abort(); } catch { /* no active recognition */ }
      keepListeningRef.current = true;
      noSpeechCountRef.current = 0;
      if (retry) setTranscript('');
    }
    if (!keepListeningRef.current) return;
    try {
      sessionRef.current += 1;
      const session = sessionRef.current;
      cancelSpeechRef.current = false;
      finalSpeechRef.current = '';
      interimSpeechRef.current = '';
      alternativesRef.current = [];
      const recognition = new SpeechRecognition();
      recognition.lang = language;
      // Browser recognition can stop after silence even with continuous=true.
      // One finalized utterance is processed once; then we restart automatically.
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3; // extra guesses help when the first one is misheard
      recognition.onstart = () => {
        if (session !== sessionRef.current) return;
        setListening(true);
        setStatus(uiAr ? 'بسمعك… قولي أمر، وبعده تقدري تقولي أمر تاني.' : 'Listening… you can give another command after this one.');
      };
      recognition.onresult = event => {
        if (sessionRef.current !== session || !keepListeningRef.current) return;
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const value = result?.[0]?.transcript || '';
          if (result.isFinal) finalText += `${value} `;
          else interimText += `${value} `;
        }
        if (finalText.trim()) {
          finalSpeechRef.current = finalText.trim();
          // Keep the other guesses of the last finished phrase as a backup.
          const last = Array.from(event.results).reverse().find(item => item.isFinal);
          alternativesRef.current = last ? Array.from(last).slice(1).map(alt => alt?.transcript?.trim()).filter(Boolean) : [];
        }
        if (interimText.trim()) interimSpeechRef.current = interimText.trim();
        const next = `${finalText} ${interimText}`.trim();
        if (next) setTranscript(next);
      };
      recognition.onerror = event => {
        if (sessionRef.current !== session) return;
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        const ar = uiAr;
        const messages = ar ? {
          'not-allowed': 'المتصفح مش مدي إذن للميكروفون. دوس على القفل جنب الرابط وفعّل Microphone.',
          'service-not-allowed': 'خدمة التعرف على الصوت مش شغالة في المتصفح ده. اكتبي الأمر بدل الكلام.',
          'audio-capture': 'مش لاقي ميكروفون شغال. اتأكدي إنه متوصل ومش مستخدم في برنامج تاني.',
          network: 'خدمة الصوت محتاجة إنترنت وماقدرتش تتصل. اتأكدي من النت وجربي تاني.',
          'language-not-supported': 'المتصفح مش بيدعم اللغة دي. جربي تختاري لغة تانية أو اكتبي الأمر.',
        } : {
          'not-allowed': 'Microphone permission denied. Please allow microphone access.',
          'service-not-allowed': 'The browser speech recognition service is unavailable. You can type instead.',
          'audio-capture': 'No working microphone was found.',
          network: 'The browser speech service could not connect. Check your internet connection.',
          'language-not-supported': 'This browser does not support that language. Pick another language or type your command.',
        };
        keepListeningRef.current = false;
        setStatus(messages[event.error] || (ar ? 'التعرف على الصوت وقف. دوسي Start وجربي تاني.' : 'Speech recognition stopped. Press Start to retry.'));
        setListening(false);
      };
      recognition.onend = () => {
        if (sessionRef.current !== session || endedSessionsRef.current.has(session)) return;
        endedSessionsRef.current.add(session);
        if (endedSessionsRef.current.size > 50) endedSessionsRef.current.delete(endedSessionsRef.current.values().next().value);
        recognitionRef.current = null;
        setListening(false);
        if (!keepListeningRef.current || cancelSpeechRef.current) return;
        // Some browsers end the session with only a partial result: use it instead of losing the phrase.
        const finalText = (finalSpeechRef.current || interimSpeechRef.current).trim();
        if (finalText) {
          noSpeechCountRef.current = 0;
          // Do not execute partial transcripts or rerun the last completed phrase.
          executeRef.current?.(finalText, { source: 'voice', alternatives: alternativesRef.current });
        } else {
          noSpeechCountRef.current += 1;
          if (noSpeechCountRef.current >= 12) {
            keepListeningRef.current = false;
            setStatus(uiAr ? 'مسمعتش صوت. دوسي Start لما تكوني جاهزة، أو اكتبي الأمر.' : 'I did not hear speech. Press Start when you are ready, or type a command.');
            return;
          }
        }
        // Respect browser-required end/start gaps and wait for a command to finish.
        const scheduleRestart = () => {
          if (!keepListeningRef.current || sessionRef.current !== session) return;
          if (busyRef.current || speakingRef.current) {
            retryTimerRef.current = setTimeout(scheduleRestart, 350);
          } else {
            startListening({ restart: true });
          }
        };
        retryTimerRef.current = setTimeout(scheduleRestart, finalText ? 450 : 700);
      };
      recognitionRef.current = recognition;
      setStatus(restart ? 'Listening for your next command…' : 'Connecting to the microphone…');
      recognition.start();
    } catch {
      keepListeningRef.current = false;
      setListening(false);
      setStatus(uiAr ? 'مقدرتش أشغل الميكروفون. اتأكدي من إذن المتصفح ودوسي Start.' : 'Could not start the microphone. Please check browser permissions and press Start.');
    }
  }

  async function executeCommand(commandText = transcript, { source = 'manual', alternatives = [] } = {}) {
    let text = typeof commandText === 'string' ? commandText.trim() : transcript.trim();
    const menuLocation = /^\/menu(?:\/|$)/.test(location.pathname);
    if (source === 'voice' && !menuLocation && parseVoiceCommands(text).type === 'unknown') {
      const better = alternatives.find(alt => parseVoiceCommands(alt).type !== 'unknown');
      if (better) { text = better; setTranscript(better); }
    }
    if (!text || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setLastCommand(null);
    setStatus('Understanding your command…');
    try {
      // Navigation, summary and save can execute without waiting for catalog requests.
      const immediate = parseVoiceCommands(text, [], [], [], { page: location.pathname });
      const catalogFree = ['navigate', 'save-meal', 'meal-summary', 'profile', 'cart', 'daily-calories', 'recommendations', 'add-recommended-meal', 'log-saved-meal', 'load-saved-meal-builder', 'custom-cart-add', 'profile-update', 'reset-today', 'confirm', 'cancel', 'batch'];
      let command = immediate;
      let { catalog, meals } = catalogCacheRef.current;
      let matchedEnglishMenu = false;
      const requestedMenuAction = menuLocation && readEnglishMenuRequest(text);
      const personalCalories = immediate.type === 'daily-calories' && requestedMenuAction?.action !== 'nutrition';
      const englishMenuRequest = requestedMenuAction && !personalCalories
        && !['confirm', 'cancel', 'cart', 'profile', 'reset-today', 'recommendations'].includes(immediate.type)
        && (immediate.type !== 'navigate' || immediate.path === '/menu') ? requestedMenuAction : null;
      if (englishMenuRequest) {
        const { data } = await api.get('/meals', { params: { voiceCatalog: '1' } });
        meals = Array.isArray(data) ? data : [];
        const currentId = location.pathname.match(/^\/menu\/([^/]+)$/)?.[1];
        let match = resolveEnglishMenuRequest(englishMenuRequest, meals, currentId);
        if (source === 'voice' && !match) {
          for (const alternative of alternatives) {
            const request = readEnglishMenuRequest(alternative);
            if (request?.action !== englishMenuRequest.action) continue;
            match = resolveEnglishMenuRequest(request, meals, currentId);
            if (match) {
              text = alternative;
              setTranscript(text);
              break;
            }
          }
        }
        if (match) {
          command = { ...match, paymentMethod: immediate.paymentMethod };
          matchedEnglishMenu = true;
        }
      }
      // Orders must resolve against the current MongoDB menu, not the warmed 60s cache.
      // This includes meals an admin added, renamed or disabled moments ago.
      // Keep the normal /meals API and ask it for a fresh lightweight voice catalog.
      if (!matchedEnglishMenu && hasOrderIntent(text) && immediate.type !== 'profile-update' && immediate.type !== 'reset-today') {
        if (!englishMenuRequest) {
          const { data: liveMenu } = await api.get('/meals', { params: { voiceCatalog: '1' } });
          if (!Array.isArray(liveMenu)) throw new Error('The current menu is unavailable. Try again.');
          meals = liveMenu;
        }
        command = parseVoiceCommands(text, Array.isArray(catalog) ? catalog : [], meals, [], { page: location.pathname });
      } else if (immediate.type === 'log-saved-meal') {
        const { data: savedMeals } = await api.get('/custom-meals');
        command = parseVoiceCommands(text, [], [], Array.isArray(savedMeals) ? savedMeals : []);
      } else if (!matchedEnglishMenu && !catalogFree.includes(immediate.type)) {
        if (Date.now() - catalogCacheRef.current.time > 60000) {
          const [ingredientResponse, mealResponse] = await Promise.all([api.get('/ingredients'), api.get('/meals')]);
          catalog = ingredientResponse.data;
          meals = mealResponse.data;
          catalogCacheRef.current = { time: Date.now(), catalog, meals };
        }
        command = parseVoiceCommands(text, Array.isArray(catalog) ? catalog : [], Array.isArray(meals) ? meals : [], [], { page: location.pathname });
      }
      if (command.type === 'clarify' && !command.candidates && /ingredient|المكون/.test(command.message || '') && Date.now() - catalogCacheRef.current.time > 5000) {
        // An ingredient the admin just added may not be in the cached list yet: refresh once and try again.
        try {
          const [ingredientResponse, mealResponse] = await Promise.all([api.get('/ingredients'), api.get('/meals')]);
          catalog = ingredientResponse.data; meals = mealResponse.data;
          catalogCacheRef.current = { time: Date.now(), catalog, meals };
          command = parseVoiceCommands(text, Array.isArray(catalog) ? catalog : [], Array.isArray(meals) ? meals : [], [], { page: location.pathname });
        } catch { /* keep the first answer */ }
      }
      if (!['confirm', 'cancel', 'clarify', 'unknown', 'place-order'].includes(command.type)) {
        setPendingMeal(null);
        setPendingAction(null);
      }
      setLastCommand(command);
      if (command.type === 'clarify' || command.type === 'unknown') {
        setStatus(command.message);
        return;
      }
      if (command.type === 'menu-filter') {
        const { category, query } = command;
        navigate('/menu', { state: { voiceMenu: { category, query } } });
        setStatus(query ? `Searching the menu for “${query}”.` : `Showing ${category === 'All' ? 'all menu items' : category}.`);
        return;
      }
      if (command.type === 'menu-info') {
        const meal = meals.find(item => String(item._id) === command.mealId);
        if (!meal) return;
        let message = `Opened ${meal.name}.`;
        if (command.action === 'ingredients') {
          message = meal.ingredients?.length ? `${meal.name}: ${meal.ingredients.join(', ')}.` : `Ingredients have not been listed for ${meal.name}.`;
        } else if (command.action === 'nutrition' || command.action === 'price') {
          const { data } = await api.get(`/meals/${encodeURIComponent(command.mealId)}`);
          if (command.action === 'price') message = `${meal.name} costs ${money(data.price)}.`;
          else if (data.nutrition?.calories != null) message = `${meal.name} has ${data.nutrition.calories} calories per serving.`;
        }
        navigate(`/menu/${encodeURIComponent(command.mealId)}`);
        setStatus(message);
        speakResponse(message, 'en-US');
        return;
      }
      if (command.type === 'navigate') {
        navigate(command.path);
        setStatus(command.message || 'Opened the page.');
        return;
      }
      if (command.type === 'place-order' && (pendingAction?.type === 'place-order' || pendingAction?.type === 'place-custom-order')) command = { type: 'confirm' }; // "اكد الطلب" while the summary is showing
      if (command.type === 'menu-order') {
        const meal = (Array.isArray(meals) ? meals : []).find(item => String(item._id) === String(command.mealId) && item.available !== false);
        if (!meal) {
          setStatus(/[\u0600-\u06FF]/.test(text) ? 'الوجبة دي مش متاحة حاليًا في المنيو. حدّثي المنيو واختاري وجبة متاحة.' : 'That meal is not currently available on the menu. Refresh the Menu and choose an available meal.');
          return;
        }
        const quantity = Math.max(1, Math.min(20, Number(command.quantity) || 1));
        const { data: updatedCart } = await api.post('/cart/items', { mealId: meal._id, quantity });
        const cartItem = (updatedCart?.items || []).find(item => String(item.meal?._id || item.meal) === String(meal._id));
        if (!cartItem) throw new Error('The server did not confirm that the menu meal was added to your cart.');
        window.dispatchEvent(new Event('fitnesso-cart-changed'));
        setStatus(/[\u0600-\u06FF]/.test(text) ? `ضفت ${quantity} من ${meal.name} للسلة. بحسبلك الإجمالي وهنأكد الطلب قبل إرساله.` : `Added ${quantity} × ${meal.name} to your cart. I’m checking the total; the order still needs your confirmation.`);
        await prepareVoiceOrder({ paymentMethod: command.paymentMethod || 'Cash on Delivery' }, text);
        return;
      }
      if (command.type === 'load-saved-meal-builder') {
        if (!location.pathname.startsWith('/custom-meal')) {
          try { sessionStorage.setItem('fitnesso-load-saved', command.hint || ''); } catch { /* storage blocked */ }
          navigate('/custom-meal');
          setStatus(/[؀-ۿ]/.test(text) ? 'فتحتلك ابني وجبتك وبحمّل وجبتك المحفوظة.' : 'Opened Build a Meal and loading your saved meal.');
          return;
        }
        const loaded = await askBuilder('load-saved-meal-builder', { hint: command.hint });
        setStatus(loaded?.message || 'I could not load the saved meal.');
        return;
      }
      if (command.type === 'custom-cart-add') {
        const added = await askBuilder('custom-cart-add');
        setStatus(added?.empty ? 'Your Build a Meal is empty. Add ingredients first.' : (added?.message || 'I could not add the meal to your bag.'));
        return;
      }
      if (command.type === 'place-order' && location.pathname.startsWith('/custom-meal')) {
        // The built meal goes into the bag first, so it is confirmed together with the rest of the food.
        const added = await askBuilder('custom-cart-add');
        if (added && !added.ok && !added.empty) { setStatus(added.message); return; }
        await prepareVoiceOrder(command, text);
        return;
      }
      if (command.type === 'place-order') {
        await prepareVoiceOrder(command, text);
        return;
      }
      if (command.type === 'confirm' && pendingMeal && !pendingAction) {
        await confirmAddMeal();
        return;
      }
      if (command.type === 'confirm') {
        if ((pendingAction?.type === 'place-order' || pendingAction?.type === 'place-custom-order') && !/(?:اكد|أكد|نفذ|ايوه|أيوه|ايوا|اطلب|confirm|yes|place)/i.test(text)) {
          setPendingAction(pendingAction);
          setStatus(/[؀-ۿ]/.test(text) ? 'عشان الطلب يتنفذ قولي «أيوه أكد» أو دوسي Confirm.' : 'To place the order say “yes, confirm” or press Confirm.');
          return;
        }
        await confirmPendingAction({ fromVoice: true });
        return;
      }
      if (command.type === 'cancel') {
        setPendingAction(null);
        setPendingMeal(null);
        setStatus('Cancelled. Nothing was changed.');
        speakResponse(/[؀-ۿ]/.test(text) ? 'تمام، ألغيت العملية.' : 'Okay, the action was cancelled.', /[؀-ۿ]/.test(text) ? 'ar-EG' : 'en-US');
        return;
      }
      if (command.type === 'profile-update' || command.type === 'reset-today' || command.type === 'batch') {
        setPendingAction({ ...command, responseLanguage: /[؀-ۿ]/.test(text) ? 'ar-EG' : 'en-US' });
        setStatus(command.type === 'reset-today'
          ? (/[؀-ۿ]/.test(text) ? 'عايزة أصفر سجلات وجبات النهارده فقط؟ قولي أيوه للتأكيد أو لا للإلغاء.' : 'Reset only today’s meal logs? Say yes to confirm or no to cancel.')
          : command.type === 'profile-update'
            ? `${/[؀-ۿ]/.test(text) ? 'هحفظ التغييرات دي بعد تأكيدك: ' : 'I will save these profile changes after confirmation: '}${summarizeProfileChanges(command.changes)}.`
            : `${/[؀-ۿ]/.test(text) ? 'هطبق التغييرات دي بعد تأكيدك: ' : 'I will apply these changes after confirmation: '}${(command.actions || []).map(item => item.type === 'reset-today' ? 'reset today’s meal logs' : summarizeProfileChanges(item.changes)).join(' · ')}.`);
        return;
      }
      if (command.type === 'log-saved-meal') {
        if (!command.mealId) {
          setStatus('You do not have a saved meal to log yet, or I could not identify which saved meal you meant. Save a meal first or say its exact name.');
          return;
        }
        const { data } = await api.post(`/custom-meals/${command.mealId}/log`, { quantity: 1, ...getLocalDayParams() }, { headers: { 'Idempotency-Key': createIdempotencyKey() } });
        if (!data?.log?._id) throw new Error('The server did not confirm that the meal was logged.');
        window.dispatchEvent(new Event('fitnesso-data-changed'));
        const n = data.log.nutrition || {};
        const arabic = /[\u0600-\u06FF]/.test(text);
        const message = arabic
          ? `تم تسجيل ${data.log.name} بنجاح ضمن سعرات النهارده. الوجبة تحتوي على ${Math.round(n.calories || 0)} سعر حراري، و${Number(n.protein || 0).toFixed(1)} جرام بروتين، و${Number(n.carbs || 0).toFixed(1)} جرام كربوهيدرات، و${Number(n.fat || 0).toFixed(1)} جرام دهون.`
          : `Successfully logged ${data.log.name} for today: ${Math.round(n.calories || 0)} calories, ${Number(n.protein || 0).toFixed(1)} grams protein, ${Number(n.carbs || 0).toFixed(1)} grams carbohydrates, and ${Number(n.fat || 0).toFixed(1)} grams fat.`;
        setStatus(message);
        speakResponse(message, arabic ? 'ar-EG' : 'en-US');
        return;
      }
      if (command.type === 'profile') {
        navigate('/profile');
        setStatus('Opened your Fitness Profile.');
        return;
      }
      if (command.type === 'cart') {
        const { data } = await api.get('/cart');
        const items = data?.items || [];
        const count = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
        const total = items.reduce((sum, item) => sum + Number(item.meal?.price || 0) * Number(item.quantity || 0), 0);
        navigate('/cart');
        setStatus(`Your cart has ${count} item(s), with a current subtotal of ${money(total)}.`);
        return;
      }
      if (command.type === 'daily-calories') {
        const { data } = await api.get('/nutrition/budget', { params: getLocalDayParams() });
        const consumed = Math.round(data.consumed?.calories || 0);
        const planned = Math.round(data.planned?.calories || 0);
        const remaining = Math.round(data.remaining?.calories || 0);
        const target = Math.round(data.profile?.calorieTarget || 0);
        const overage = Math.round(data.overage?.calories || 0);
        const arabic = /[\u0600-\u06FF]/.test(text);
        const message = arabic
          ? `استهلكتي النهارده ${consumed} سعر حراري، وفيه ${planned} سعر حراري في الطلبات. فاضلك ${remaining} من هدفك اليومي ${target}${overage ? `، وتجاوزتي الهدف بمقدار ${overage} سعر حراري` : ''}.`
          : `Today: ${consumed} kcal consumed, ${planned} kcal planned in orders, ${remaining} kcal remaining from your ${target} kcal target${overage ? `, with an overage of ${overage} kcal` : ''}.`;
        setStatus(message);
        speakResponse(message, arabic ? 'ar-EG' : 'en-US');
        return;
      }
      if (command.type === 'recommendations') {
        const { data } = await api.get('/ai/recommendations');
        const ids = (data.recommendations || []).slice(0, 3).map(item => item.mealId);
        const { data: meals } = await api.get('/meals');
        const names = ids.map(id => meals.find(meal => String(meal._id) === String(id))?.name).filter(Boolean);
        navigate('/menu');
        setStatus(names.length ? `Your top personalized menu matches are: ${names.join(', ')}. Review them on the Menu page.` : 'Open the Menu page to review available meals for your saved profile.');
        return;
      }
      if (command.type === 'menu-meal') {
        const meal = meals.find(item => String(item._id) === String(command.mealId));
        if (!meal) { setStatus(/[؀-ۿ]/.test(text) ? 'الوجبة دي مبقتش متاحة. حدّثي المنيو.' : 'That menu meal is no longer available. Please refresh the Menu.'); return; }
        if (command.action === 'add') {
          // Adding to the cart is reversible and costs nothing, so it runs right away. Only placing an order asks for confirmation.
          const quantity = command.quantity || 1;
          await api.post('/cart/items', { mealId: meal._id, quantity });
          window.dispatchEvent(new Event('fitnesso-cart-changed'));
          if (!location.pathname.startsWith('/cart')) navigate('/cart');
          const added = /[؀-ۿ]/.test(text) ? `تمت إضافة ${quantity}× ${meal.name} للسلة. قولي «اطلب» لما تكوني جاهزة.` : `Added ${quantity}× ${meal.name} to your cart. Say “place my order” when you are ready.`;
          setStatus(added);
          speakResponse(added, /[؀-ۿ]/.test(text) ? 'ar-EG' : 'en-US');
          return;
        }
        setPendingMeal({ ...meal, voiceAction: command.action, reason: 'Matched to an available menu meal in the FITNESSO database.' });
        setStatus(command.action === 'remove' ? 'Review the cart item removal. It will only happen after you confirm.' : 'Review this menu item. It will only be added after you confirm.');
        return;
      }
      if (command.type === 'add-recommended-meal') {
        const { data } = await api.get('/ai/recommendations');
        const top = data.recommendations?.[0];
        if (!top?.mealId) { setStatus('No personalized meal is available yet. Complete your Fitness Profile and try again.'); return; }
        const { data: meals } = await api.get('/meals');
        const meal = meals.find(item => String(item._id) === String(top.mealId));
        if (!meal) { setStatus('The recommended meal is no longer available. Please refresh the Menu.'); return; }
        setPendingMeal({ ...meal, reason: top.reason || 'Top match from your saved nutrition profile.' });
        setStatus('Review this menu item. It will only be added after you confirm.');
        return;
      }
      if (command.type === 'ingredient' || command.type === 'meal-summary' || command.type === 'save-meal') {
        if (!location.pathname.startsWith('/custom-meal')) {
          navigate('/custom-meal');
          setStatus('Opened Build a Meal. Repeat your command once the page loads.');
          return;
        }
        const result = await new Promise(resolve => {
          window.dispatchEvent(new CustomEvent('fitnesso-voice-command', { detail: { ...command, resolve } }));
          window.setTimeout(() => resolve({ ok: false, message: 'Build a Meal is still loading. Please try the command again.' }), 2500);
        });
        setStatus(result?.message || (result?.ok ? 'Your meal was updated.' : 'I could not update the meal.'));
        if (result?.ok && command.type === 'ingredient' && hasOrderIntent(text)) {
          await new Promise(done => window.setTimeout(done, 250));
          const added = await askBuilder('custom-cart-add');
          if (added && !added.ok && !added.empty) { setStatus(added.message); return; }
          await prepareVoiceOrder({ paymentMethod: 'Cash on Delivery' }, text);
        } // "change it and order"
        return;
      }
      setStatus('I could not safely execute that command. Please rephrase it.');
    } catch (error) {
      const code = error?.response?.status;
      if (code === 401) {
        setStatus('Please log in first. I will open the login page.');
        navigate('/login');
      } else if (code === 409) {
        setStatus(apiMessage(error) || 'Complete your Fitness Profile first.');
      } else {
        setStatus(apiMessage(error) || 'I could not complete that action. Your data has not been changed.');
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // Recognition callbacks are created before React updates; call the latest executor.
  executeRef.current = executeCommand;

  async function confirmAddMeal() {
    if (!pendingMeal || busy) return;
    setBusy(true);
    try {
      if (pendingMeal.voiceAction === 'remove') {
        await api.delete(`/cart/items/${pendingMeal._id}`);
        setStatus(`${pendingMeal.name} was removed from your cart.`);
      } else {
        await api.post('/cart/items', { mealId: pendingMeal._id, quantity: 1 });
        setStatus(`${pendingMeal.name} was added to your cart.`);
      }
      window.dispatchEvent(new Event('fitnesso-cart-changed'));
      setPendingMeal(null);
      navigate('/cart');
    } catch (error) {
      setStatus(apiMessage(error) || 'The meal could not be added. Your cart was not changed.');
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    stopListening({ cancel: true });
    stopSpeaking();
    setTranscript('');
    setPendingMeal(null);
    setLastCommand(null);
    setStatus('Command cancelled. Nothing was changed.');
  }

  return <>
    <button className="fitnesso-voice-fab" type="button" aria-label="Open FITNESSO voice assistant" aria-expanded={open} onClick={() => setOpen(value => { if (value) stopListening({ cancel: true }); return !value; })}>
      <Mic size={20}/><span>Ask FITNESSO</span>
    </button>
    {open && <section className="fitnesso-voice-panel" role="dialog" aria-modal="false" aria-labelledby="fitnesso-voice-title">
      <header className="fitnesso-voice-header"><div><span className="eyebrow">FITNESSO AI</span><h3 id="fitnesso-voice-title">Voice Assistant</h3><small>{speaking ? 'Speaking…' : busy ? 'Processing…' : listening ? 'Listening…' : 'Ready'}</small></div><div className="fitnesso-voice-header-actions"><button type="button" aria-label={muted?'Unmute voice':'Mute voice'} title={muted?'Unmute voice':'Mute voice'} onClick={()=>{setMuted(value=>!value);if(!muted)stopSpeaking();}}>{muted?<VolumeX size={17}/>:<Volume2 size={17}/>}</button><button type="button" aria-label="Stop speaking" title="Stop speaking" onClick={stopSpeaking} disabled={!speaking}><StopCircle size={17}/></button><button type="button" aria-label="Close assistant" onClick={() => { stopListening({ cancel: true }); stopSpeaking(); setOpen(false); }}><X size={18}/></button></div></header>
      <label className="fitnesso-voice-language"><span>Language / اللغة</span><select value={language} onChange={event => setLanguage(event.target.value)} disabled={listening}><option value="ar-EG">العربية — Egyptian Arabic</option><option value="en-US">English</option></select></label>
      <div className={`fitnesso-voice-listening ${listening ? 'is-listening' : ''} ${speaking ? 'is-speaking' : ''}`} aria-live="polite"><span className="fitnesso-voice-pulse"><Mic size={19}/></span><div><strong>{speaking ? 'Speaking… / بتكلم' : listening ? 'Listening… / بسمعك' : busy ? 'Processing… / بفكر' : 'Ready when you are'}</strong><small>{speechSupported ? 'Keep speaking: clear commands run, then the microphone listens again. Say save meal to save the current bowl.' : 'Speech recognition is unavailable. Use text commands below.'}</small></div><div className="fitnesso-voice-wave" aria-hidden="true"><i/><i/><i/><i/><i/></div></div>
      <label className="fitnesso-voice-transcript"><span>Recognized text / الكلام اللي اتعرف</span><textarea rows="3" onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); executeCommand(transcript, { source: 'manual' }); } }} value={transcript} onChange={event => { setTranscript(event.target.value); finalSpeechRef.current = ''; }} placeholder="مثال: ضيف ٢٠٠ جرام فراخ / Add 200 grams of chicken"/></label>
      <div className="fitnesso-voice-controls">
        {!listening ? <button type="button" className="btn btn-lime" onClick={() => startListening()} disabled={!speechSupported}><Mic size={16}/> Start</button> : <button type="button" className="btn btn-dark" onClick={() => stopListening()}><MicOff size={16}/> Stop</button>}
        <button type="button" onClick={() => startListening({ retry: true })} disabled={!speechSupported || listening}><RotateCcw size={15}/> Retry</button>
        <button type="button" onClick={cancel}><X size={15}/> Cancel</button>
      </div>
      <button type="button" className="btn btn-dark fitnesso-voice-run" onClick={() => executeCommand(transcript, { source: 'manual' })} disabled={busy || !transcript.trim()}><Send size={16}/>{busy ? 'Processing…' : 'Run typed / edited command'}</button>
      {pendingAction && <div className="fitnesso-voice-confirm"><b>{pendingAction.type === 'place-order' || pendingAction.type === 'place-custom-order' ? 'Confirm placing this order?' : pendingAction.type === 'reset-today' ? 'Confirm reset today’s meals?' : 'Confirm these changes?'}</b><p>{pendingAction.type === 'place-custom-order' ? `${pendingAction.mealName}: ${pendingAction.lines} · ${money(pendingAction.total)} · Cash on Delivery` : pendingAction.type === 'place-order' ? `${pendingAction.names} · ${money(pendingAction.total)} · ${pendingAction.paymentMethod} · ${pendingAction.customer?.address}` : pendingAction.type === 'profile-update' ? summarizeProfileChanges(pendingAction.changes) : pendingAction.type === 'batch' ? pendingAction.actions.map(item => item.type === 'reset-today' ? 'Reset today’s meal logs' : summarizeProfileChanges(item.changes)).join(' · ') : 'Only today’s consumed meal log entries will be removed. Saved meals, orders, payments, and previous days will remain unchanged.'}</p><div><button type="button" className="btn btn-lime" disabled={busy} onClick={() => confirmPendingAction()}><CheckCircle2 size={15}/> Confirm</button><button type="button" onClick={() => { setPendingAction(null); setStatus('Cancelled. Nothing was changed.'); }}>Cancel</button></div></div>}
      {pendingMeal && <div className="fitnesso-voice-confirm"><b>{pendingMeal.voiceAction === 'remove' ? 'Confirm removing this meal?' : 'Confirm adding this meal?'}</b><p>{pendingMeal.name} · {money(pendingMeal.price)} · {pendingMeal.nutrition?.calories ?? '—'} kcal</p><small>{pendingMeal.reason}</small><div><button type="button" className="btn btn-lime" disabled={busy} onClick={confirmAddMeal}><ShoppingBag size={15}/> {pendingMeal.voiceAction === 'remove' ? 'Confirm removal' : 'Confirm add to cart'}</button><button type="button" onClick={() => { setPendingMeal(null); setStatus('Cancelled. Nothing was added to your cart.'); }}>Cancel</button></div></div>}
      <p className="fitnesso-voice-status" role="status" aria-live="polite">{status}</p>
      {lastCommand?.type === 'clarify' && lastCommand.candidates?.length > 0 && <small>Available matches: {lastCommand.candidates.join(', ')}</small>}
      <small className="fitnesso-voice-note"><Volume2 size={13}/> Voice replies are off by default (text only); press the speaker button to turn them on. The microphone waits while FITNESSO is speaking to avoid hearing its own reply. You can mute or stop playback at any time.</small><small className="fitnesso-voice-note"><Mic size={13}/> Microphone stays active across commands until you press Stop. Browser silence limits may interrupt listening; press Start to resume. Ambiguous commands require clarification.</small>
      <small className="fitnesso-voice-note"><CheckCircle2 size={13}/> Orders are never placed by voice without a separate confirmation step.</small>
    </section>}
  </>;
}
