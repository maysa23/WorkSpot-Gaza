import { isMotionAllowed } from './motion-utils.js';

const XRAY_MODES = {
  normal: {
    label: 'العرض العادي',
    summary: 'وضع العرض الافتراضي للمساحة — بيانات تجريبية (Demo).',
    solar: 'الطاقة الشمسية: نشطة (Demo 86%)',
    battery: 'البطارية الاحتياطية: جاهزة (Demo 78%)',
    internet: 'الإنترنت المزدوج: متصل ومستقر (Demo)',
  },
  solar: {
    label: 'مسار الطاقة الشمسية',
    summary: 'المسار الرئيسي يغذي المقاعد ونقاط الشحن مباشرة من الألواح الشمسية (Demo).',
    solar: 'الطاقة الشمسية: تغذية مباشرة للمقاعد (Demo 86%)',
    battery: 'البطارية الاحتياطية: شحن فائض (Demo 78%)',
    internet: 'الإنترنت المزدوج: متصل على خط الطاقة الرئيسي (Demo)',
  },
  backup: {
    label: 'الإنترنت والبطارية',
    summary: 'في حال انخفاض الشمس أو تبديل الخط، تتحول المقاعد ونقطة الإنترنت للبطارية الاحتياطية (Demo).',
    solar: 'الطاقة الشمسية: منخفضة / غيوم جزئية (Demo 34%)',
    battery: 'البطارية الاحتياطية: نشطة وتغذي المقاعد والراوتر (Demo 78%)',
    internet: 'الإنترنت المزدوج: تحويل تلقائي مستقر (Demo)',
  },
};

export function initEnergyXRay({
  containerEl,
  modeButtons,
  summaryEl,
  solarEl,
  batteryEl,
  internetEl,
} = {}) {
  if (!containerEl) return null;

  function setMode(modeKey) {
    const data = XRAY_MODES[modeKey] || XRAY_MODES.normal;

    containerEl.dataset.xrayMode = modeKey;
    containerEl.classList.toggle('is-xray-active', modeKey !== 'normal');
    containerEl.classList.toggle('is-motion-reduced', !isMotionAllowed());

    if (Array.isArray(modeButtons) || modeButtons instanceof NodeList) {
      modeButtons.forEach((btn) => {
        const active = btn.dataset.xrayMode === modeKey;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    if (summaryEl) summaryEl.textContent = data.summary;
    if (solarEl) solarEl.textContent = data.solar;
    if (batteryEl) batteryEl.textContent = data.battery;
    if (internetEl) internetEl.textContent = data.internet;
  }

  if (Array.isArray(modeButtons) || modeButtons instanceof NodeList) {
    modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.dataset.xrayMode));
    });
  }

  setMode('normal');

  return { setMode };
}