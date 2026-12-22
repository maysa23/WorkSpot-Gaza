import { initPassCard } from './pass-card-3d.js';
import { initEnergyXRay } from './energy-xray.js';
import { initInitiativeShelf } from './initiative-shelf.js';
import * as THREE from 'three';
import gsap from 'gsap';
import { MOTION, isMotionAllowed, isRTL, autoPause, bindMotionToggle } from './motion-utils.js';

const SCENE_SETTINGS = {
  tiltX: 0.12,
  tiltY: 0.22,
  smoothFactor: 0.08,
  cameraDuration: 1.15,
  lightIntensity: 2.3,
  seatLift: 0.14,
  seatColors: {
    free: 0x3fbf7f,
    booked: 0x6b6b6b,
    lowPower: 0xe0a33a,
  },
};

const CAMERA_VIEWS = {
  overview: {
    pos: [0, 3.4, 6.8],
    target: [0, 0.5, 0],
    badge: 'نظرة عامة',
    title: 'توزيع مساحة العمل المشتركة',
    desc: 'نموذج يوضّح تقسيم المقاعد الفردية الهادئة، طاولة الفرق، ونقطة الطاقة الشمسية والإنترنت.',
    status: '3 مناطق تفاعلية متاحة للمعاينة',
  },
  quiet: {
    pos: [-2.1, 2.1, 3.9],
    target: [-1.15, 0.65, 0.1],
    badge: 'منطقة الهدوء',
    title: 'المقاعد الفردية والدراسية',
    desc: 'مكاتب فردية بإضاءة مركّزة ومنافذ شحن مباشرة مناسبة للدراسة والعمل العميق.',
    status: '18 مقعداً متاحاً حالياً',
  },
  team: {
    pos: [2.1, 2.2, 4.0],
    target: [1.1, 0.65, 0.0],
    badge: 'فرق ومشاريع',
    title: 'طاولة الاجتماعات والعمل الجماعي',
    desc: 'مساحة مجهزة للفرق الناشئة والنقاشات التقنية مع شاشة عرض مشتركة.',
    status: '4 مقاعد متبقية',
  },
  power: {
    pos: [0, 2.3, 3.8],
    target: [0, 0.9, -1.1],
    badge: 'بنية تحتية مستمرة',
    title: 'نقطة الطاقة الشمسية والإنترنت',
    desc: 'تغذية كهربائية متواصلة واتصال إنترنت مزدوج لضمان استقرار العمل دون انقطاع.',
    status: 'تعمل بكفاءة 100%',
  },
};

const DEMO_SEATS = [
  { id: 'A-01', zone: 'quiet', zoneLabel: 'منطقة الهدوء', status: 'free', power: 'طاقة شمسية مستقرة', x: -1.75, z: 0.55 },
  { id: 'A-02', zone: 'quiet', zoneLabel: 'منطقة الهدوء', status: 'lowPower', power: 'طاقة منخفضة (بطارية)', x: -1.35, z: 0.55 },
  { id: 'A-03', zone: 'quiet', zoneLabel: 'منطقة الهدوء', status: 'booked', power: 'محجوز حالياً', x: -0.95, z: 0.55 },
  { id: 'B-01', zone: 'team', zoneLabel: 'فرق ومشاريع', status: 'free', power: 'طاقة شمسية مستقرة', x: 0.95, z: 0.65 },
  { id: 'B-02', zone: 'team', zoneLabel: 'فرق ومشاريع', status: 'free', power: 'طاقة شمسية مستقرة', x: 1.55, z: 0.65 },
  { id: 'B-03', zone: 'team', zoneLabel: 'فرق ومشاريع', status: 'booked', power: 'محجوز حالياً', x: 1.25, z: -0.35 },
];

const STATUS_TEXT = {
  free: 'متاح (أخضر)',
  booked: 'محجوز (رمادي)',
  lowPower: 'طاقة منخفضة (كهرماني)',
};

const canvas = document.getElementById('workspot-3d-canvas');
if (canvas) {
  const stage = canvas.parentElement;
  const viewButtons = document.querySelectorAll('[data-cam-view]');
  const zoneBadge = document.getElementById('zone-badge');
  const zoneTitle = document.getElementById('zone-title');
  const zoneDesc = document.getElementById('zone-desc');
  const zoneStatus = document.getElementById('zone-status');
  const motionToggleBtn = document.getElementById('spaces-motion-toggle');

  const seatIdEl = document.getElementById('seat-detail-id');
  const seatZoneEl = document.getElementById('seat-detail-zone');
  const seatStatusEl = document.getElementById('seat-detail-status');
  const seatPowerEl = document.getElementById('seat-detail-power');
  const seatNoticeEl = document.getElementById('seat-preview-notice');
  const seatListEl = document.getElementById('seat-accessible-list');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOTION.lowPower ? 1.5 : 2));
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  renderer.shadowMap.enabled = !MOTION.lowPower;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, stage.clientWidth / stage.clientHeight, 0.1, 50);
  const sideSign = isRTL() ? -1 : 1;
  const lookTarget = new THREE.Vector3(...CAMERA_VIEWS.overview.target);
  camera.position.set(CAMERA_VIEWS.overview.pos[0] * sideSign, CAMERA_VIEWS.overview.pos[1], CAMERA_VIEWS.overview.pos[2]);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const interactiveZones = [];
  const seatMeshes = [];
  let activeHoverZone = null;
  let activeHoverSeat = null;
  let running = true;
  let rafId = null;

  const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 };
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();

  function initLighting() {
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, SCENE_SETTINGS.lightIntensity);
    keyLight.position.set(4 * sideSign, 7, 4.5);
    keyLight.castShadow = !MOTION.lowPower;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const accentLight = new THREE.PointLight(0x38bdf8, 1.4, 8);
    accentLight.position.set(0, 2.2, -1.2);
    scene.add(accentLight);
  }

  function buildWorkspaceHub() {
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.18, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.15 })
    );
    platform.position.y = -0.09;
    platform.receiveShadow = true;
    rootGroup.add(platform);

    const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.8 });

    // 1. ركن المقاعد الفردية
    const quietZone = new THREE.Group();
    quietZone.position.set(-1.35, 0, 0.15);
    quietZone.userData = { interactive: true, viewKey: 'quiet', baseY: 0 };
    rootGroup.add(quietZone);

    const singleDesk = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.1, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.2 })
    );
    singleDesk.position.y = 0.72;
    singleDesk.castShadow = !MOTION.lowPower;
    singleDesk.receiveShadow = true;
    quietZone.add(singleDesk);

    [[-0.65, -0.45], [0.65, -0.45], [-0.65, 0.45], [0.65, 0.45]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 12), metalMat);
      leg.position.set(x, 0.36, z);
      leg.castShadow = !MOTION.lowPower;
      quietZone.add(leg);
    });

    const laptopBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.025, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.7 })
    );
    laptopBase.position.set(0, 0.785, 0.05);
    laptopBase.castShadow = !MOTION.lowPower;
    quietZone.add(laptopBase);

    const laptopScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.28, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.45 })
    );
    laptopScreen.position.set(0, 0.92, -0.1);
    laptopScreen.rotation.x = -0.18;
    quietZone.add(laptopScreen);

    interactiveZones.push(quietZone);

    // 2. طاولة الفرق والاجتماعات
    const teamZone = new THREE.Group();
    teamZone.position.set(1.25, 0, 0.15);
    teamZone.userData = { interactive: true, viewKey: 'team', baseY: 0 };
    rootGroup.add(teamZone);

    const teamTable = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.11, 1.25),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5, metalness: 0.15 })
    );
    teamTable.position.y = 0.72;
    teamTable.castShadow = !MOTION.lowPower;
    teamTable.receiveShadow = true;
    teamZone.add(teamTable);

    [[-0.75, -0.5], [0.75, -0.5], [-0.75, 0.5], [0.75, 0.5]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 12), metalMat);
      leg.position.set(x, 0.36, z);
      leg.castShadow = !MOTION.lowPower;
      teamZone.add(leg);
    });

    [-0.45, 0.45].forEach((offsetX) => {
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.06, 20),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 })
      );
      seat.position.set(offsetX, 0.45, 0.78);
      seat.castShadow = !MOTION.lowPower;
      teamZone.add(seat);
    });

    interactiveZones.push(teamZone);

    // 3. وحدة الطاقة الشمسية والإنترنت
    const powerZone = new THREE.Group();
    powerZone.position.set(0, 0, -1.05);
    powerZone.userData = { interactive: true, viewKey: 'power', baseY: 0 };
    rootGroup.add(powerZone);

    const hubTower = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.25, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 })
    );
    hubTower.position.y = 0.625;
    hubTower.castShadow = !MOTION.lowPower;
    powerZone.add(hubTower);

    const energyCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.42, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.7,
        roughness: 0.2,
      })
    );
    energyCore.position.set(0, 0.78, 0.13);
    powerZone.add(energyCore);

    interactiveZones.push(powerZone);

    // 4. كتل المقاعد التفاعلية (Floor Plan Lift)
    const seatGeo = new THREE.BoxGeometry(0.28, 0.12, 0.28);
    DEMO_SEATS.forEach((s) => {
      const col = SCENE_SETTINGS.seatColors[s.status] ?? SCENE_SETTINGS.seatColors.free;
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.45,
        emissive: col,
        emissiveIntensity: s.status === 'free' ? 0.25 : 0.05,
      });
      const mesh = new THREE.Mesh(seatGeo, mat);
      mesh.position.set(s.x, 0.06, s.z);
      mesh.userData = { seat: s, baseY: 0.06 };
      mesh.castShadow = !MOTION.lowPower;
      rootGroup.add(mesh);
      seatMeshes.push(mesh);
    });
  }

  function renderSeatInfo(seat) {
    if (!seat) return;
    if (seatIdEl) seatIdEl.textContent = `المقعد: ${seat.id}`;
    if (seatZoneEl) seatZoneEl.textContent = `المنطقة: ${seat.zoneLabel}`;
    if (seatStatusEl) seatStatusEl.textContent = `الحالة: ${STATUS_TEXT[seat.status] ?? seat.status}`;
    if (seatPowerEl) seatPowerEl.textContent = `الطاقة: ${seat.power}`;
  }

  function selectSeat(seat) {
    renderSeatInfo(seat);
    if (seatNoticeEl) {
      if (seat.status === 'free') {
        seatNoticeEl.textContent = `تم اختيار المقعد ${seat.id} (${seat.zoneLabel}) — جاهز لمعاينة الحجز (Demo).`;
      } else if (seat.status === 'lowPower') {
        seatNoticeEl.textContent = `المقعد ${seat.id} يعمل على طاقة منخفضة حالياً (Demo).`;
      } else {
        seatNoticeEl.textContent = `المقعد ${seat.id} محجوز حالياً؛ اختر مقعداً متاحاً باللون الأخضر.`;
      }
    }
    document.dispatchEvent(new CustomEvent('workspot:seat-selected', { detail: seat }));
  }

  function buildAccessibleSeatList() {
    if (!seatListEl) return;
    seatListEl.innerHTML = '';
    DEMO_SEATS.forEach((seat) => {
      const li = document.createElement('li');
      li.className = `seat-list-item is-${seat.status}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seat-list-btn';
      btn.textContent = `${seat.id} — ${seat.zoneLabel} (${STATUS_TEXT[seat.status]})`;
      btn.addEventListener('click', () => selectSeat(seat));
      li.appendChild(btn);
      seatListEl.appendChild(li);
    });
  }

  function updateInfoPanel(viewKey) {
    const info = CAMERA_VIEWS[viewKey];
    if (!info) return;
    if (zoneBadge) zoneBadge.textContent = info.badge;
    if (zoneTitle) zoneTitle.textContent = info.title;
    if (zoneDesc) zoneDesc.textContent = info.desc;
    if (zoneStatus) zoneStatus.textContent = info.status;
  }

  function focusCamera(viewKey) {
    const preset = CAMERA_VIEWS[viewKey];
    if (!preset) return;

    viewButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.camView === viewKey);
    });
    updateInfoPanel(viewKey);

    const nextPos = {
      x: preset.pos[0] * sideSign,
      y: preset.pos[1],
      z: preset.pos[2],
    };
    const nextTarget = {
      x: preset.target[0] * sideSign,
      y: preset.target[1],
      z: preset.target[2],
    };

    if (!isMotionAllowed()) {
      camera.position.set(nextPos.x, nextPos.y, nextPos.z);
      lookTarget.set(nextTarget.x, nextTarget.y, nextTarget.z);
      camera.lookAt(lookTarget);
      renderer.render(scene, camera);
      return;
    }

    gsap.to(camera.position, {
      ...nextPos,
      duration: SCENE_SETTINGS.cameraDuration,
      ease: 'power3.inOut',
    });

    gsap.to(lookTarget, {
      ...nextTarget,
      duration: SCENE_SETTINGS.cameraDuration,
      ease: 'power3.inOut',
    });
  }

  function getInteractiveZone(obj) {
    let curr = obj;
    while (curr) {
      if (curr.userData && curr.userData.interactive) return curr;
      curr = curr.parent;
    }
    return null;
  }

  function setHoverSeat(seatMesh) {
    if (activeHoverSeat === seatMesh) return;
    if (activeHoverSeat) {
      if (!isMotionAllowed()) {
        activeHoverSeat.position.y = activeHoverSeat.userData.baseY;
      } else {
        gsap.to(activeHoverSeat.position, { y: activeHoverSeat.userData.baseY, duration: 0.25, ease: 'power2.out' });
      }
    }
    activeHoverSeat = seatMesh;
    if (activeHoverSeat) {
      renderSeatInfo(activeHoverSeat.userData.seat);
      if (!isMotionAllowed()) {
        activeHoverSeat.position.y = activeHoverSeat.userData.baseY + SCENE_SETTINGS.seatLift;
      } else {
        gsap.to(activeHoverSeat.position, {
          y: activeHoverSeat.userData.baseY + SCENE_SETTINGS.seatLift,
          duration: 0.25,
          ease: 'back.out(2)',
        });
      }
    }
  }

  function setHoverZone(zone) {
    if (activeHoverZone === zone) return;

    if (activeHoverZone) {
      if (!isMotionAllowed()) {
        activeHoverZone.position.y = activeHoverZone.userData.baseY;
      } else {
        gsap.to(activeHoverZone.position, { y: activeHoverZone.userData.baseY, duration: 0.3, ease: 'power2.out' });
      }
    }

    activeHoverZone = zone;

    if (activeHoverZone) {
      if (!isMotionAllowed()) {
        activeHoverZone.position.y = activeHoverZone.userData.baseY + 0.08;
      } else {
        gsap.to(activeHoverZone.position, { y: activeHoverZone.userData.baseY + 0.08, duration: 0.3, ease: 'power2.out' });
      }
      updateInfoPanel(activeHoverZone.userData.viewKey);
    }
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    pointer.targetX = nx;
    pointer.targetY = ny;

    pointerNDC.set(nx, ny);
    raycaster.setFromCamera(pointerNDC, camera);

    const seatHit = raycaster.intersectObjects(seatMeshes, false)[0]?.object ?? null;
    const zoneHits = raycaster.intersectObjects(interactiveZones, true);
    const zoneHit = zoneHits.length ? getInteractiveZone(zoneHits[0].object) : null;

    setHoverSeat(seatHit);
    setHoverZone(seatHit ? null : zoneHit);
    canvas.style.cursor = seatHit || zoneHit ? 'pointer' : 'default';
  }

  function onCanvasClick(e) {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    raycaster.setFromCamera(pointerNDC, camera);

    const seatHit = raycaster.intersectObjects(seatMeshes, false)[0]?.object ?? null;
    if (seatHit) {
      selectSeat(seatHit.userData.seat);
      return;
    }

    const zoneHits = raycaster.intersectObjects(interactiveZones, true);
    if (zoneHits.length) {
      const zone = getInteractiveZone(zoneHits[0].object);
      if (zone) focusCamera(zone.userData.viewKey);
    }
  }

  function onResize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOTION.lowPower ? 1.5 : 2));
    renderer.setSize(width, height);
  }

  function renderLoop() {
    if (!running) return;
    if (isMotionAllowed()) {
      pointer.currentX += (pointer.targetX - pointer.currentX) * SCENE_SETTINGS.smoothFactor;
      pointer.currentY += (pointer.targetY - pointer.currentY) * SCENE_SETTINGS.smoothFactor;

      rootGroup.rotation.y = pointer.currentX * SCENE_SETTINGS.tiltY;
      rootGroup.rotation.x = -pointer.currentY * SCENE_SETTINGS.tiltX;
    }

    camera.lookAt(lookTarget);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(renderLoop);
  }

  function start() {
    if (running) return;
    running = true;
    renderLoop();
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
  }

  viewButtons.forEach((btn) => {
    btn.addEventListener('click', () => focusCamera(btn.dataset.camView));
  });
  stage.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('click', onCanvasClick);
  window.addEventListener('resize', onResize);

  bindMotionToggle(motionToggleBtn, (allowed) => {
    if (!allowed) {
      rootGroup.rotation.set(0, 0, 0);
      renderer.render(scene, camera);
    }
  });

  autoPause(canvas, start, stop);
  initLighting();
  buildWorkspaceHub();
  buildAccessibleSeatList();
  renderSeatInfo(DEMO_SEATS[0]);
  renderLoop();

  const passController = initPassCard({
    cardEl: document.querySelector('.pass-card'),
    flipBtn: document.getElementById('pass-flip-btn'),
    confirmBtn: document.getElementById('pass-confirm-btn'),
    stackEl: document.getElementById('my-passes-stack'),
    seatCodeEl: document.getElementById('pass-seat-code'),
    zoneEl: document.getElementById('pass-zone'),
    timeEl: document.getElementById('pass-time'),
    powerEl: document.getElementById('pass-power'),
    qrEl: document.getElementById('pass-qr-box'),
  });

  if (passController) {
    passController.setSeatData(DEMO_SEATS[0]);
    document.addEventListener('workspot:seat-selected', (e) => {
      passController.setSeatData(e.detail);
    });
  }

  const xrayStageEl = canvas.closest('.space-3d-stage') || stage;
  const xrayController = initEnergyXRay({
    containerEl: xrayStageEl,
    modeButtons: document.querySelectorAll('[data-xray-mode]'),
    summaryEl: document.getElementById('xray-summary'),
    solarEl: document.getElementById('xray-solar-status'),
    batteryEl: document.getElementById('xray-battery-status'),
    internetEl: document.getElementById('xray-internet-status'),
  });

  if (xrayController) {
    document.querySelectorAll('[data-xray-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.xrayMode === 'solar') {
          focusCamera('power');
        }
      });
    });
  }

  initInitiativeShelf();
}