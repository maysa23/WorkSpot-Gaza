import * as THREE from 'three';
import gsap from 'gsap';
import { MOTION, isMotionAllowed, isRTL, autoPause, bindMotionToggle } from './motion-utils.js';

const HOME_SCENE = {
  tiltX: 0.08,
  tiltY: 0.14,
  smoothFactor: 0.07,
  cameraDuration: 1.05,
  lightIntensity: 2.1,
};

const HOME_VIEWS = {
  overview: {
    pos: [0, 3.2, 6.6],
    target: [0, 0.45, 0],
    badge: 'نظرة عامة',
    title: 'مساحة عمل واقعية ومستقرة',
    desc: 'توزيع عملي يجمع بين مقاعد العمل الهادئة، طاولة الفرق، ونقطة الطاقة والإنترنت.',
    status: 'جاهز للعمل اليومي',
  },
  quiet: {
    pos: [-2.0, 2.0, 3.8],
    target: [-1.2, 0.55, 0.15],
    badge: 'مقاعد فردية',
    title: 'ركن الدراسة والعمل الفردي',
    desc: 'مكتب هادئ وكرسي مريح مع نقطة شحن قريبة للتركيز والبرمجة.',
    status: 'مقاعد فردية متاحة',
  },
  team: {
    pos: [2.0, 2.0, 3.9],
    target: [1.2, 0.55, 0.15],
    badge: 'اجتماعات وفرق',
    title: 'طاولة العمل الجماعي',
    desc: 'مساحة مجهزة للنقاشات، مراجعة المشاريع، والعمل التعاوني.',
    status: 'مناسبة للفرق الصغيرة',
  },
  power: {
    pos: [0, 2.2, 3.7],
    target: [0, 0.85, -1.0],
    badge: 'طاقة وإنترنت',
    title: 'وحدة الطاقة الشمسية والاتصال',
    desc: 'لوح شمسي ونظام تغذية مستمر لدعم استقرار الأجهزة والإنترنت.',
    status: 'تشغيل مستقر',
  },
};

const canvas = document.getElementById('home-3d-canvas');
if (canvas) {
  const stage = canvas.parentElement;
  const viewButtons = document.querySelectorAll('[data-home-view]');
  const badgeEl = document.getElementById('home-zone-badge');
  const titleEl = document.getElementById('home-zone-title');
  const descEl = document.getElementById('home-zone-desc');
  const statusEl = document.getElementById('home-zone-status');
  const motionToggleBtn = document.getElementById('home-motion-toggle');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOTION.lowPower ? 1.5 : 2));
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  renderer.shadowMap.enabled = !MOTION.lowPower;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, stage.clientWidth / stage.clientHeight, 0.1, 50);
  const sideSign = isRTL() ? -1 : 1;
  const lookTarget = new THREE.Vector3(...HOME_VIEWS.overview.target);
  camera.position.set(HOME_VIEWS.overview.pos[0] * sideSign, HOME_VIEWS.overview.pos[1], HOME_VIEWS.overview.pos[2]);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const interactiveZones = [];
  let activeHover = null;
  let energyIndicator = null;
  let running = true;
  let rafId = null;

  const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 };
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();

  function createRealisticChair(seatColor = 0x475569, frameColor = 0x334155) {
    const chair = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.45, metalness: 0.5 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.75, metalness: 0.05 });

    const seatPad = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.42), cushionMat);
    seatPad.position.y = 0.44;
    seatPad.castShadow = !MOTION.lowPower;
    seatPad.receiveShadow = true;
    chair.add(seatPad);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.05), cushionMat);
    backrest.position.set(0, 0.64, 0.18);
    backrest.rotation.x = -0.1;
    backrest.castShadow = !MOTION.lowPower;
    chair.add(backrest);

    [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.44, 10), frameMat);
      leg.position.set(x, 0.22, z);
      leg.castShadow = !MOTION.lowPower;
      chair.add(leg);
    });

    return chair;
  }

  function initLighting() {
    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, HOME_SCENE.lightIntensity);
    keyLight.position.set(4 * sideSign, 6.5, 4.2);
    keyLight.castShadow = !MOTION.lowPower;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const softFill = new THREE.PointLight(0x7dd3fc, 0.85, 8);
    softFill.position.set(-2.5 * sideSign, 2.2, 2.0);
    scene.add(softFill);
  }

  function buildRealisticHub() {
    const floorBase = new THREE.Mesh(
      new THREE.BoxGeometry(5.4, 0.16, 3.3),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.1 })
    );
    floorBase.position.y = -0.08;
    floorBase.receiveShadow = true;
    rootGroup.add(floorBase);

    const dividerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
    const dividerLine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 2.4), dividerMat);
    dividerLine.position.set(0, 0.005, 0.15);
    rootGroup.add(dividerLine);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 0.62, metalness: 0.05 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.65 });

    const quietGroup = new THREE.Group();
    quietGroup.position.set(-1.35, 0, 0.2);
    quietGroup.userData = { interactive: true, viewKey: 'quiet', baseY: 0 };
    rootGroup.add(quietGroup);

    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.07, 0.95), woodMat);
    deskTop.position.y = 0.72;
    deskTop.castShadow = !MOTION.lowPower;
    deskTop.receiveShadow = true;
    quietGroup.add(deskTop);

    [[-0.62, -0.38], [0.62, -0.38], [-0.62, 0.38], [0.62, 0.38]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), legMat);
      leg.position.set(x, 0.36, z);
      leg.castShadow = !MOTION.lowPower;
      quietGroup.add(leg);
    });

    const laptopBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.02, 0.29),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.5 })
    );
    laptopBase.position.set(0, 0.765, 0.04);
    quietGroup.add(laptopBase);

    const laptopScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.26, 0.018),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x0284c7, emissiveIntensity: 0.25 })
    );
    laptopScreen.position.set(0, 0.89, -0.09);
    laptopScreen.rotation.x = -0.16;
    quietGroup.add(laptopScreen);

    const quietChair = createRealisticChair(0x3b6e8c, 0x334155);
    quietChair.position.set(0, 0, 0.62);
    quietChair.rotation.y = Math.PI;
    quietGroup.add(quietChair);

    interactiveZones.push(quietGroup);

    const teamGroup = new THREE.Group();
    teamGroup.position.set(1.3, 0, 0.2);
    teamGroup.userData = { interactive: true, viewKey: 'team', baseY: 0 };
    rootGroup.add(teamGroup);

    const teamTable = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.075, 1.05), woodMat);
    teamTable.position.y = 0.72;
    teamTable.castShadow = !MOTION.lowPower;
    teamTable.receiveShadow = true;
    teamGroup.add(teamTable);

    [[-0.7, -0.42], [0.7, -0.42], [-0.7, 0.42], [0.7, 0.42]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.055), legMat);
      leg.position.set(x, 0.36, z);
      leg.castShadow = !MOTION.lowPower;
      teamGroup.add(leg);
    });

    [-0.42, 0.42].forEach((xPos) => {
      const chair = createRealisticChair(0x4f7765, 0x334155);
      chair.position.set(xPos, 0, 0.68);
      chair.rotation.y = Math.PI;
      teamGroup.add(chair);
    });

    interactiveZones.push(teamGroup);

    const powerGroup = new THREE.Group();
    powerGroup.position.set(0, 0, -1.02);
    powerGroup.userData = { interactive: true, viewKey: 'power', baseY: 0 };
    rootGroup.add(powerGroup);

    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.95, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.5 })
    );
    cabinet.position.y = 0.475;
    cabinet.castShadow = !MOTION.lowPower;
    cabinet.receiveShadow = true;
    powerGroup.add(cabinet);

    const solarFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.05, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 })
    );
    solarFrame.position.set(0, 1.12, 0);
    solarFrame.rotation.x = 0.25;
    solarFrame.castShadow = !MOTION.lowPower;
    powerGroup.add(solarFrame);

    const solarPanel = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.02, 0.64),
      new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.25, metalness: 0.6 })
    );
    solarPanel.position.set(0, 1.15, 0.01);
    solarPanel.rotation.x = 0.25;
    powerGroup.add(solarPanel);

    energyIndicator = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      })
    );
    energyIndicator.position.set(0.36, 0.78, 0.18);
    powerGroup.add(energyIndicator);

    interactiveZones.push(powerGroup);
  }

  function updatePanel(viewKey) {
    const info = HOME_VIEWS[viewKey];
    if (!info) return;
    if (badgeEl) badgeEl.textContent = info.badge;
    if (titleEl) titleEl.textContent = info.title;
    if (descEl) descEl.textContent = info.desc;
    if (statusEl) statusEl.textContent = info.status;
  }

  function focusView(viewKey) {
    const preset = HOME_VIEWS[viewKey];
    if (!preset) return;

    viewButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.homeView === viewKey);
    });
    updatePanel(viewKey);

    const nextPos = { x: preset.pos[0] * sideSign, y: preset.pos[1], z: preset.pos[2] };
    const nextTarget = { x: preset.target[0] * sideSign, y: preset.target[1], z: preset.target[2] };

    if (!isMotionAllowed()) {
      camera.position.set(nextPos.x, nextPos.y, nextPos.z);
      lookTarget.set(nextTarget.x, nextTarget.y, nextTarget.z);
      camera.lookAt(lookTarget);
      renderer.render(scene, camera);
      return;
    }

    gsap.to(camera.position, { ...nextPos, duration: HOME_SCENE.cameraDuration, ease: 'power3.inOut' });
    gsap.to(lookTarget, { ...nextTarget, duration: HOME_SCENE.cameraDuration, ease: 'power3.inOut' });
  }

  function findInteractiveGroup(obj) {
    let curr = obj;
    while (curr) {
      if (curr.userData && curr.userData.interactive) return curr;
      curr = curr.parent;
    }
    return null;
  }

  function setHover(zone) {
    if (activeHover === zone) return;
    if (activeHover) {
      if (!isMotionAllowed()) activeHover.position.y = activeHover.userData.baseY;
      else gsap.to(activeHover.position, { y: activeHover.userData.baseY, duration: 0.25, ease: 'power2.out' });
    }
    activeHover = zone;
    if (activeHover) {
      if (!isMotionAllowed()) activeHover.position.y = activeHover.userData.baseY + 0.05;
      else gsap.to(activeHover.position, { y: activeHover.userData.baseY + 0.05, duration: 0.25, ease: 'power2.out' });
      updatePanel(activeHover.userData.viewKey);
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
    const hits = raycaster.intersectObjects(interactiveZones, true);
    const zone = hits.length ? findInteractiveGroup(hits[0].object) : null;
    setHover(zone);
    canvas.style.cursor = zone ? 'pointer' : 'default';
  }

  function onCanvasClick(e) {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(interactiveZones, true);
    if (hits.length) {
      const zone = findInteractiveGroup(hits[0].object);
      if (zone) focusView(zone.userData.viewKey);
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

  function renderLoop(now = 0) {
    if (!running) return;
    if (isMotionAllowed()) {
      pointer.currentX += (pointer.targetX - pointer.currentX) * HOME_SCENE.smoothFactor;
      pointer.currentY += (pointer.targetY - pointer.currentY) * HOME_SCENE.smoothFactor;

      rootGroup.rotation.y = pointer.currentX * HOME_SCENE.tiltY;
      rootGroup.rotation.x = -pointer.currentY * HOME_SCENE.tiltX;

      if (energyIndicator) {
        energyIndicator.material.emissiveIntensity = 0.45 + Math.sin(now * 0.0025) * 0.15;
      }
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

  // إيقاع فصول السكرول (شريط تقدم + مؤشر الفصل الحالي + إبراز القسم النشط بهدوء)
  function initRhythmicChapters() {
    const chapters = Array.from(document.querySelectorAll('main > section, section[id]'));
    if (!chapters.length) return;

    let progressBar = document.querySelector('.ws-scroll-progress');
    if (!progressBar) {
      progressBar = document.createElement('div');
      progressBar.className = 'ws-scroll-progress';
      const fill = document.createElement('div');
      fill.className = 'ws-scroll-progress__fill';
      progressBar.appendChild(fill);
      document.body.appendChild(progressBar);
    }
    const fillEl = progressBar.querySelector('.ws-scroll-progress__fill');

    let hud = document.querySelector('.ws-chapter-hud');
    if (!hud) {
      hud = document.createElement('div');
      hud.className = 'ws-chapter-hud';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'ws-chapter-hud__title';
      const pctSpan = document.createElement('span');
      pctSpan.className = 'ws-chapter-hud__pct';
      hud.appendChild(titleSpan);
      hud.appendChild(pctSpan);
      document.body.appendChild(hud);
    }
    const titleSpan = hud.querySelector('.ws-chapter-hud__title');
    const pctSpan = hud.querySelector('.ws-chapter-hud__pct');

    const getTitle = (sec, idx) => {
      const h = sec.querySelector('h1, h2, h3');
      const raw = (h && h.textContent.trim()) || sec.id || `فصل ${idx + 1}`;
      return raw.length > 32 ? `${raw.slice(0, 32)}…` : raw;
    };
    const chapterTitles = chapters.map(getTitle);

    const sync = () => {
      const vh = window.innerHeight || 1;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));

      if (fillEl) fillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
      if (pctSpan) pctSpan.textContent = `${Math.round(ratio * 100)}%`;

      let activeIdx = 0;
      let bestScore = -Infinity;

      chapters.forEach((sec, idx) => {
        const rect = sec.getBoundingClientRect();
        const visible = Math.max(0, Math.min(vh, rect.bottom) - Math.max(0, rect.top));
        const prog = Math.min(1, Math.max(0, visible / Math.min(vh, Math.max(1, rect.height))));
        sec.style.setProperty('--chapter-progress', prog.toFixed(3));

        const dist = Math.abs(rect.top + rect.height * 0.42 - vh * 0.45);
        const score = visible - dist * 0.25;
        if (score > bestScore) {
          bestScore = score;
          activeIdx = idx;
        }
      });

      if (titleSpan) titleSpan.textContent = chapterTitles[activeIdx] || '';

      const allowed = isMotionAllowed();
      chapters.forEach((sec, idx) => {
        sec.dataset.chapterActive = idx === activeIdx ? '1' : '0';
        if (!allowed) {
          sec.style.opacity = '1';
          sec.style.transform = 'none';
          sec.style.transition = '';
          return;
        }
        sec.style.transition = 'opacity 0.35s ease, transform 0.4s ease';
        const isNear = Math.abs(idx - activeIdx) <= 1;
        sec.style.opacity = isNear ? '1' : '0.62';
        sec.style.transform = idx === activeIdx ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)';
      });
    };

    let rafPending = false;
    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(() => {
          sync();
          rafPending = false;
        });
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    sync();
  }

  viewButtons.forEach((btn) => btn.addEventListener('click', () => focusView(btn.dataset.homeView)));
  stage.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('click', onCanvasClick);
  window.addEventListener('resize', onResize);

  bindMotionToggle(motionToggleBtn, (allowed) => {
    if (!allowed) {
      rootGroup.rotation.set(0, 0, 0);
      if (energyIndicator) energyIndicator.material.emissiveIntensity = 0.45;
      renderer.render(scene, camera);
    }
    initRhythmicChapters();
  });

  autoPause(canvas, start, stop);
  initLighting();
  buildRealisticHub();
  updatePanel('overview');
  initRhythmicChapters();
  renderLoop();
}