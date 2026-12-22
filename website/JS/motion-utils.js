export const MOTION = {
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  lowPower:
    window.innerWidth < 768 ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4),
  userDisabled: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};

const MOTION_LABELS = {
  ar: { pause: 'إيقاف الحركة 3D', resume: 'تشغيل الحركة 3D' },
  en: { pause: 'Pause 3D Motion', resume: 'Resume 3D Motion' },
};

export function isMotionAllowed() {
  return !MOTION.userDisabled;
}

export function isRTL() {
  return document.dir === 'rtl' || document.documentElement.dir === 'rtl';
}

export function autoPause(canvas, start, stop) {
  if (!canvas) return () => {};

  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting && !document.hidden && isMotionAllowed()) start();
      else stop();
    },
    { threshold: 0.1 }
  );
  observer.observe(canvas);

  const onVisibility = () => {
    if (document.hidden) stop();
    else if (isMotionAllowed()) start();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

export function bindMotionToggle(buttonEl, onChange) {
  if (!buttonEl) return () => {};

  const syncLabel = () => {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
    const dict = MOTION_LABELS[lang] || MOTION_LABELS.ar;
    const active = isMotionAllowed();
    buttonEl.setAttribute('aria-pressed', String(active));
    buttonEl.textContent = active ? dict.pause : dict.resume;
  };

  const onClick = () => {
    MOTION.userDisabled = !MOTION.userDisabled;
    syncLabel();
    onChange?.(isMotionAllowed());
  };

  const onLang = () => syncLabel();

  syncLabel();
  buttonEl.addEventListener('click', onClick);
  window.addEventListener('workspot:langchange', onLang);

  return () => {
    buttonEl.removeEventListener('click', onClick);
    window.removeEventListener('workspot:langchange', onLang);
  };
}