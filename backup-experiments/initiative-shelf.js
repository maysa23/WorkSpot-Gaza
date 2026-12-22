import { isMotionAllowed } from './motion-utils.js';

const SHELF = {
  maxTilt: 4.5,
  liftY: -4,
};

export function initInitiativeShelf({ containerSelector = '#upcoming-initiatives .initiatives-grid', cardSelector = '.initiative-card' } = {}) {
  const grid = document.querySelector(containerSelector);
  if (!grid) return null;

  const cards = Array.from(grid.querySelectorAll(cardSelector));

  cards.forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      if (!isMotionAllowed()) {
        card.style.transform = '';
        return;
      }
      const rect = card.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      const rx = (-ny * SHELF.maxTilt * 2).toFixed(2);
      const ry = (nx * SHELF.maxTilt * 2).toFixed(2);
      card.style.transform = `perspective(900px) translateY(${SHELF.liftY}px) rotateX(${rx}deg) rotateY(${ry}deg)`;
    });

    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
    });
  });

  return { count: cards.length };
}