import * as THREE from 'three';
import gsap from 'gsap';
import { MOTION, isMotionAllowed, isRTL, autoPause, bindMotionToggle } from './motion-utils.js';

const STORAGE_SEATS_KEY = 'workspot_seats_v1';

const DEFAULT_SEATS = [
  { id: 'A-01', x: -2.2, z: -1.3, zoneKey: 'quiet', status: 'free', powerKey: 'solar' },
  { id: 'A-02', x: -1.3, z: -1.3, zoneKey: 'quiet', status: 'booked', powerKey: 'solar' },
  { id: 'B-01', x: 0.4, z: -1.0, zoneKey: 'team', status: 'free', powerKey: 'solar' },
  { id: 'B-02', x: 1.4, z: -1.0, zoneKey: 'team', status: 'lowPower', powerKey: 'battery' },
  { id: 'C-01', x: 2.2, z: 1.2, zoneKey: 'power', status: 'free', powerKey: 'solar' },
  { id: 'C-02', x: -1.8, z: 1.2, zoneKey: 'quiet', status: 'free', powerKey: 'solar' },
];

const CAM_VIEWS = {
  overview: { center: { x: 0, z: 0 }, distance: 5.8 },
  quiet: { center: { x: -1.8, z: -0.9 }, distance: 3.6 },
  team: { center: { x: 0.9, z: -1.0 }, distance: 3.6 },
  power: { center: { x: 2.1, z: 1.2 }, distance: 3.4 },
};

const LABELS = {
  ar: {
    zones: { quiet: 'منطقة الهدوء', team: 'طاولة الفرق', power: 'نقطة الطاقة والإنترنت' },
    statuses: { free: 'متاح', booked: 'غير متاح', lowPower: 'غير متاح' },
    powers: { solar: 'طاقة شمسية مستقرة', battery: 'بطارية احتياطية' },
    seat: 'المقعد',
    zone: 'المنطقة',
    status: 'الحالة',
    power: 'الطاقة',
    captionSolar: 'الوضع الحالي: معاينة الطاقة الشمسية — مستقرة 100% (بيانات تجريبية).',
    captionRouter: 'الوضع الحالي: معاينة الإنترنت — فايبر مزدوج نشط (بيانات تجريبية).',
    xrayNormal: 'وضع العرض الافتراضي للمساحة — بيانات تجريبية (Demo).',
    xraySolar: 'مسار الطاقة الشمسية نشط — تغذية 86% (Demo).',
    xrayBackup: 'الإنترنت المزدوج والبطارية الاحتياطية نشطان — 78% (Demo).',
  },
  en: {
    zones: { quiet: 'Quiet Zone', team: 'Team Table', power: 'Power & Internet Hub' },
    statuses: { free: 'Available', booked: 'Not available', lowPower: 'Not available' },
    powers: { solar: 'Stable Solar', battery: 'Backup Battery' },
    seat: 'Seat',
    zone: 'Zone',
    status: 'Status',
    power: 'Power',
    captionSolar: 'Current mode: Solar preview — 100% stable (demo data).',
    captionRouter: 'Current mode: Internet preview — dual fiber active (demo data).',
    xrayNormal: 'Default workspace view — demo data.',
    xraySolar: 'Solar energy path active — 86% output (Demo).',
    xrayBackup: 'Dual fiber & backup battery active — 78% (Demo).',
  },
};

const SEAT_COLORS = { free: 0x3fbf7f, booked: 0x6b6b6b, lowPower: 0xe0a33a };

function loadSeats() {
  try {
    const raw = localStorage.getItem(STORAGE_SEATS_KEY);
    if (!raw) return DEFAULT_SEATS.map((s) => ({ ...s }));
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_SEATS.map((s) => ({ ...s }));
  } catch {
    return DEFAULT_SEATS.map((s) => ({ ...s }));
  }
}

function saveSeats(list) {
  try {
    localStorage.setItem(STORAGE_SEATS_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('workspot:seats-updated', { detail: { seats: list } }));
  } catch {}
}

export function createFloorPlanScene({ canvas, onHoverSeat, onSelectSeat }) {
  if (!canvas) return null;
  canvas.style.touchAction = 'pan-y';

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOTION.lowPower ? 1.5 : 2));
  renderer.shadowMap.enabled = !MOTION.lowPower;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  let sideSign = isRTL() ? -1 : 1;
  const camera = new THREE.PerspectiveCamera(40, Math.max(canvas.clientWidth, 1) / Math.max(canvas.clientHeight, 1), 0.1, 60);
  camera.position.set(0, 7.2, 6.2);
  camera.lookAt(0, 0, 0);

  const lookTarget = new THREE.Vector3(0, 0, 0);
  const seats = [];
  let hovered = null;
  let selected = null;
  let currentView = CAM_VIEWS.overview;
  let running = true;
  let rafId = null;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.8));
  const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.8);
  dirLight.position.set(4 * sideSign, 8, 5);
  dirLight.castShadow = !MOTION.lowPower;
  scene.add(dirLight);

  const lamp = new THREE.SpotLight(0xfff1d6, 2.6, 14, 0.55, 0.6);
  lamp.position.set(0, 6.5, 0);
  scene.add(lamp, lamp.target);

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.25, 5.2),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })
  );
  floor.position.y = -0.125;
  floor.receiveShadow = true;
  scene.add(floor);

  const seatGeo = new THREE.BoxGeometry(0.68, 0.36, 0.68);

  const tooltip = document.createElement('div');
  tooltip.style.cssText = [
    'position:fixed',
    'z-index:9999',
    'pointer-events:none',
    'display:none',
    'padding:6px 10px',
    'border-radius:8px',
    'font-size:12px',
    'font-weight:700',
    'background:rgba(15,23,42,0.92)',
    'color:#f8fafc',
    'box-shadow:0 6px 18px rgba(0,0,0,0.22)',
    'white-space:nowrap',
  ].join(';');
  document.body.appendChild(tooltip);

  function getAvailabilityText(seat) {
    const isEn = document.documentElement.lang === 'en';
    const isFree = seat.status === 'free';
    return `${seat.id} • ${isEn ? (isFree ? 'Available' : 'Not available') : (isFree ? 'متاح' : 'غير متاح')}`;
  }

  function moveTooltip(e) {
    if (!hovered) return;
    tooltip.style.left = `${e.clientX + 14}px`;
    tooltip.style.top = `${e.clientY - 34}px`;
  }

  function renderOnce() {
    renderer.render(scene, camera);
  }

  function buildSeats(seatList = []) {
    seats.forEach((m) => scene.remove(m));
    seats.length = 0;
    hovered = null;
    selected = null;

    seatList.forEach((s) => {
      const c = SEAT_COLORS[s.status] ?? SEAT_COLORS.free;
      const mat = new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.5,
        emissive: c,
        emissiveIntensity: s.status === 'free' ? 0.22 : 0.05,
      });
      const mesh = new THREE.Mesh(seatGeo, mat);
      mesh.position.set(s.x, 0.25, s.z);
      mesh.userData = s;
      mesh.castShadow = !MOTION.lowPower;
      mesh.receiveShadow = true;
      scene.add(mesh);
      seats.push(mesh);
    });
    renderOnce();
  }

  function liftSeat(mesh, lifted) {
    if (!mesh) return;
    const targetY = lifted ? 0.42 : 0.25;
    if (!isMotionAllowed()) {
      mesh.position.y = targetY;
      renderOnce();
      return;
    }
    gsap.to(mesh.position, { y: targetY, duration: 0.25, ease: lifted ? 'back.out(2)' : 'power2.out' });
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function pickSeat(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(seats)[0]?.object ?? null;
  }

  function setHovered(mesh, e = null) {
    if (mesh === hovered) {
      if (mesh && e) moveTooltip(e);
      return;
    }
    if (hovered && hovered !== selected) liftSeat(hovered, false);
    hovered = mesh;
    if (mesh) {
      liftSeat(mesh, true);
      tooltip.textContent = getAvailabilityText(mesh.userData);
      tooltip.style.display = 'block';
      if (e) moveTooltip(e);
      onHoverSeat?.(mesh.userData);
    } else {
      tooltip.style.display = 'none';
      if (selected) onHoverSeat?.(selected.userData);
    }
    canvas.style.cursor = mesh ? 'pointer' : 'default';
  }

  function selectSeat(id) {
    const mesh = seats.find((m) => m.userData.id === id);
    if (!mesh) return;
    if (selected && selected !== mesh) liftSeat(selected, false);
    selected = mesh;
    liftSeat(mesh, true);
  }

  canvas.addEventListener('pointermove', (e) => setHovered(pickSeat(e), e));
  canvas.addEventListener('pointerleave', () => setHovered(null));
  canvas.addEventListener('click', (e) => {
    const mesh = pickSeat(e);
    if (!mesh) return;
    selectSeat(mesh.userData.id);
    if (hovered === mesh) tooltip.textContent = getAvailabilityText(mesh.userData);
    onSelectSeat?.(mesh.userData);
  });

  function focusZone(view) {
    currentView = view;
    const { center = { x: 0, z: 0 }, distance = 6.2 } = view;
    gsap.killTweensOf([camera.position, lookTarget]);

    const endPos = {
      x: center.x + distance * 0.45 * sideSign,
      y: distance * 1.05,
      z: center.z + distance * 0.95,
    };

    if (!isMotionAllowed()) {
      camera.position.set(endPos.x, endPos.y, endPos.z);
      lookTarget.set(center.x, 0, center.z);
      camera.lookAt(lookTarget);
      renderOnce();
      return;
    }

    const animState = {
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      tx: lookTarget.x,
      tz: lookTarget.z,
    };

    gsap.to(animState, {
      x: endPos.x,
      y: endPos.y,
      z: endPos.z,
      tx: center.x,
      tz: center.z,
      duration: 0.9,
      ease: 'power3.inOut',
      onUpdate: () => {
        camera.position.set(animState.x, animState.y, animState.z);
        lookTarget.set(animState.tx, 0, animState.tz);
        camera.lookAt(lookTarget);
        renderOnce();
      },
    });
  }

  function setDirection(rtl) {
    const next = rtl ? -1 : 1;
    if (next === sideSign) return;
    sideSign = next;
    dirLight.position.x = 4 * sideSign;
    focusZone(currentView);
  }

  function resize() {
    const w = Math.max(canvas.clientWidth, 1);
    const h = Math.max(canvas.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOTION.lowPower ? 1.5 : 2));
    renderer.setSize(w, h, false);
    renderOnce();
  }

  new ResizeObserver(resize).observe(canvas);
  window.addEventListener('resize', resize);
  resize();

  function tick() {
    if (!running) return;
    if (hovered && isMotionAllowed()) lamp.target.position.lerp(hovered.position, 0.12);
    renderOnce();
    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    running = true;
    tick();
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
  }

  function resetPose() {
    seats.forEach((m) => {
      gsap.killTweensOf(m.position);
      m.position.y = m === selected ? 0.42 : 0.25;
    });
    renderOnce();
  }

  autoPause(canvas, start, stop);
  tick();

  return { buildSeats, selectSeat, focusZone, setDirection, start, stop, resetPose, renderOnce };
}

function mountFloorPlanAuto() {
  const canvas = document.getElementById('workspot-3d-canvas') || document.getElementById('home-3d-canvas');
  if (!canvas) return;

  const seatsData = loadSeats();
  let activeSeat = seatsData[0];
  let captionKey = null;

  const getLang = () => (document.documentElement.lang === 'en' ? 'en' : 'ar');

  function ensureLiveLine() {
    let el = document.getElementById('floor-plan-seat-live');
    if (!el && canvas.parentElement) {
      el = document.createElement('p');
      el.id = 'floor-plan-seat-live';
      el.setAttribute('aria-live', 'polite');
      el.style.cssText = 'margin-top:8px;font-size:0.9rem;font-weight:600;';
      canvas.parentElement.appendChild(el);
    }
    return el;
  }

  function renderSeatPanel(seat) {
    const dict = LABELS[getLang()];
    const zoneText = dict.zones[seat.zoneKey] || seat.zoneKey;
    const statusText = dict.statuses[seat.status] || seat.status;
    const powerText = dict.powers[seat.powerKey] || seat.powerKey;

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText('seat-detail-id', `${dict.seat}: ${seat.id}`);
    setText('seat-detail-zone', `${dict.zone}: ${zoneText}`);
    setText('seat-detail-status', `${dict.status}: ${statusText}`);
    setText('seat-detail-power', `${dict.power}: ${powerText}`);

    setText('pass-seat-code', seat.id);
    setText('pass-qr-box', `QR-DEMO • ${seat.id}`);
    setText('pass-zone', zoneText);
    setText('pass-power', powerText);

    const liveEl = ensureLiveLine();
    if (liveEl) liveEl.textContent = `${dict.seat}: ${seat.id} • ${dict.zone}: ${zoneText} • ${dict.status}: ${statusText} • ${dict.power}: ${powerText}`;

    document.querySelectorAll('.seat-list-btn').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.seat === seat.id));
    });
  }

  const list = document.getElementById('seat-accessible-list');

  function renderSeatList() {
    if (!list) return;
    const dict = LABELS[getLang()];
    list.replaceChildren(
      ...seatsData.map((seat) => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'seat-list-btn';
        btn.dataset.seat = seat.id;
        btn.textContent = `${seat.id} • ${dict.zones[seat.zoneKey]} • ${dict.statuses[seat.status]}`;
        btn.addEventListener('click', () => {
          activeSeat = seat;
          sceneApi.selectSeat(seat.id);
          renderSeatPanel(seat);
        });
        li.appendChild(btn);
        return li;
      })
    );
  }

  const sceneApi = createFloorPlanScene({
    canvas,
    onHoverSeat: (seat) => {
      activeSeat = seat;
      renderSeatPanel(seat);
    },
    onSelectSeat: (seat) => {
      const order = ['free', 'booked', 'lowPower'];
      seat.status = order[(order.indexOf(seat.status) + 1) % order.length];
      saveSeats(seatsData);
      activeSeat = seat;
      sceneApi.buildSeats(seatsData);
      sceneApi.selectSeat(seat.id);
      renderSeatList();
      renderSeatPanel(seat);
    },
  });

  if (!sceneApi) return;
  sceneApi.buildSeats(seatsData);
  sceneApi.focusZone(CAM_VIEWS.overview);
  renderSeatList();
  renderSeatPanel(activeSeat);
  if (!isMotionAllowed()) {
    sceneApi.stop();
    sceneApi.resetPose();
  }

  document.querySelectorAll('[data-cam-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = CAM_VIEWS[btn.getAttribute('data-cam-view')] || CAM_VIEWS.overview;
      document.querySelectorAll('[data-cam-view]').forEach((b) => b.classList.toggle('is-active', b === btn));
      sceneApi.focusZone(preset);
    });
  });

  const captionEl = document.getElementById('pass-3d-caption');
  const showCaption = (key) => {
    captionKey = key;
    if (captionEl && key) captionEl.textContent = LABELS[getLang()][key];
  };

  document.getElementById('hub-solar-btn')?.addEventListener('click', () => {
    sceneApi.focusZone(CAM_VIEWS.power);
    showCaption('captionSolar');
  });
  document.getElementById('hub-router-btn')?.addEventListener('click', () => {
    sceneApi.focusZone(CAM_VIEWS.overview);
    showCaption('captionRouter');
  });

  document.querySelectorAll('[data-xray-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-xray-mode');
      document.querySelectorAll('[data-xray-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));
      const summary = document.getElementById('xray-summary');
      const dict = LABELS[getLang()];
      if (summary) {
        summary.textContent = mode === 'solar' ? dict.xraySolar : mode === 'backup' ? dict.xrayBackup : dict.xrayNormal;
      }
      if (mode === 'solar') sceneApi.focusZone(CAM_VIEWS.power);
      else sceneApi.focusZone(CAM_VIEWS.overview);
    });
  });

  const passCard = document.querySelector('.pass-card');
  document.getElementById('pass-flip-btn')?.addEventListener('click', () => {
    passCard?.classList.toggle('is-flipped');
  });
  document.getElementById('pass-confirm-btn')?.addEventListener('click', () => {
    const stack = document.getElementById('my-passes-stack');
    const code = document.getElementById('pass-seat-code')?.textContent || 'A-01';
    if (!stack) return;
    stack.querySelector('.pass-stack-empty')?.remove();
    const li = document.createElement('li');
    li.textContent = getLang() === 'en' ? `Seat ${code} — Confirmed (Demo)` : `مقعد ${code} — مؤكد (Demo)`;
    stack.prepend(li);
  });

  const motionBtn = document.getElementById('spaces-motion-toggle') || document.getElementById('home-motion-toggle');
  bindMotionToggle(motionBtn, (allowed) => {
    if (allowed) sceneApi.start();
    else {
      sceneApi.stop();
      sceneApi.resetPose();
    }
  });

  window.addEventListener('workspot:langchange', (e) => {
    const lang = e.detail?.lang === 'en' ? 'en' : 'ar';
    sceneApi.setDirection(lang === 'ar');
    renderSeatList();
    renderSeatPanel(activeSeat);
    showCaption(captionKey);
  });

  window.addEventListener('workspot:select-seat', (e) => {
    const seat = seatsData.find((s) => s.id === e.detail?.id);
    if (!seat) return;
    activeSeat = seat;
    sceneApi.selectSeat(seat.id);
    renderSeatPanel(seat);
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountFloorPlanAuto);
else mountFloorPlanAuto();