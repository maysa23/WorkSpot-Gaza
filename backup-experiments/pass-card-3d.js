import gsap from 'gsap';
import { isMotionAllowed, isRTL } from './motion-utils.js';

const CARD = {
  maxTilt: 11,
  damping: 0.1,
  glareStrength: 0.35,
  flipDuration: 0.75,
};

export function initPassCard({
  cardEl,
  flipBtn,
  confirmBtn,
  stackEl,
  seatCodeEl,
  zoneEl,
  timeEl,
  powerEl,
  qrEl,
} = {}) {
  if (!cardEl) return null;

  const frontEl = cardEl.querySelector('.pass-card-front');
  const backEl = cardEl.querySelector('.pass-card-back');
  const glareEl = cardEl.querySelector('.pass-card-glare');

  let tx = 0;
  let ty = 0;
  let cx = 0;
  let cy = 0;
  let flipped = false;
  let isConfirming = false;
  let rafId = null;

  function applyTransform() {
    const rtlFlip = isRTL() ? -180 : 180;
    const flipDeg = flipped ? rtlFlip : 0;
    if (!isMotionAllowed()) {
      cardEl.style.transform = `perspective(950px) rotateY(${flipDeg}deg)`;
      return;
    }
    cardEl.style.transform = `perspective(950px) rotateX(${cy.toFixed(2)}deg) rotateY(${(cx + flipDeg).toFixed(2)}deg)`;
  }

  function tick() {
    if (isMotionAllowed() && !isConfirming) {
      cx += (tx - cx) * CARD.damping;
      cy += (ty - cy) * CARD.damping;
      applyTransform();
    }
    rafId = requestAnimationFrame(tick);
  }

  cardEl.addEventListener('pointermove', (e) => {
    if (!isMotionAllowed() || isConfirming) return;
    const rect = cardEl.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;

    tx = nx * CARD.maxTilt * 2;
    ty = -ny * CARD.maxTilt * 2;

    if (glareEl) {
      const px = ((nx + 0.5) * 100).toFixed(1);
      const py = ((ny + 0.5) * 100).toFixed(1);
      glareEl.style.background = `radial-gradient(circle at ${px}% ${py}%, rgba(255,255,255,${CARD.glareStrength}), transparent 62%)`;
    }
  });

  cardEl.addEventListener('pointerleave', () => {
    tx = 0;
    ty = 0;
    if (glareEl) glareEl.style.background = 'transparent';
  });

  function setFlipped(nextState) {
    flipped = typeof nextState === 'boolean' ? nextState : !flipped;
    cardEl.classList.toggle('is-flipped', flipped);
    if (frontEl) frontEl.setAttribute('aria-hidden', String(flipped));
    if (backEl) backEl.setAttribute('aria-hidden', String(!flipped));
    applyTransform();
  }

  function setSeatData(seat) {
    if (!seat) return;
    if (seatCodeEl) seatCodeEl.textContent = seat.id || 'A-01';
    if (zoneEl) zoneEl.textContent = seat.zoneLabel || 'منطقة الهدوء';
    if (timeEl) timeEl.textContent = seat.timeSlot || 'اليوم • 10:00 ص – 02:00 م (Demo)';
    if (powerEl) powerEl.textContent = seat.power || 'طاقة شمسية مستقرة';
    if (qrEl) qrEl.textContent = `QR-DEMO • ${seat.id || 'A-01'}`;
  }

  function addPassToStack(seatInfo) {
    if (!stackEl) return;
    const emptyMsg = stackEl.querySelector('.pass-stack-empty');
    if (emptyMsg) emptyMsg.remove();

    const badge = document.createElement('li');
    badge.className = 'pass-stack-item';
    badge.textContent = `بطاقة مؤكدة (Demo): ${seatInfo.code} — ${seatInfo.zone} (${seatInfo.time})`;
    stackEl.prepend(badge);
  }

  function confirmBooking() {
    if (isConfirming) return;
    const currentData = {
      code: seatCodeEl ? seatCodeEl.textContent : 'A-01',
      zone: zoneEl ? zoneEl.textContent : 'منطقة الهدوء',
      time: timeEl ? timeEl.textContent : 'اليوم (Demo)',
    };

    if (!isMotionAllowed()) {
      cardEl.classList.add('is-stamped');
      addPassToStack(currentData);
      document.dispatchEvent(new CustomEvent('workspot:pass-confirmed', { detail: currentData }));
      return;
    }

    isConfirming = true;
    tx = 0;
    ty = 0;
    cx = 0;
    cy = 0;

    gsap
      .timeline({
        onComplete: () => {
          addPassToStack(currentData);
          document.dispatchEvent(new CustomEvent('workspot:pass-confirmed', { detail: currentData }));
          gsap.set(cardEl, { x: 0, y: 0, scale: 1, opacity: 1 });
          cardEl.classList.remove('is-stamped');
          setFlipped(false);
          isConfirming = false;
        },
      })
      .to(cardEl, { scale: 0.96, duration: 0.14, ease: 'power2.out' })
      .to(cardEl, { scale: 1.03, duration: 0.25, ease: 'back.out(2.5)' })
      .add(() => cardEl.classList.add('is-stamped'))
      .to(
        cardEl,
        {
          y: 28,
          scale: 0.65,
          opacity: 0,
          duration: 0.55,
          ease: 'power2.in',
        },
        '+=0.3'
      );
  }

  if (flipBtn) {
    flipBtn.addEventListener('click', () => setFlipped());
  }

  if (confirmBtn) {
    confirmBtn.addEventListener('click', confirmBooking);
  }

  tick();

  return {
    setSeatData,
    setFlipped,
    confirmBooking,
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
    },
  };
}