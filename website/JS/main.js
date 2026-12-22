(() => {
  const LANG_KEY = 'workspot_lang_v1';

  const DICT = {
    ar: {
      tagline: 'مساحتك. وقتك. إنجازك.',
      nav_home: 'الرئيسية',
      nav_about: 'عن المنصة',
      nav_spaces: 'المساحات والمبادرات',
      nav_features: 'المميزات',
      nav_how: 'كيف تعمل',
      nav_contact: 'تواصل معنا',
      login: 'تسجيل الدخول',
      get_started: 'ابدأ الآن',
      register_space: 'سجّل مساحتك',
      dash_nav_overview: 'لوحة التحكم',
      home_3d_sub: 'تجربة تفاعلية 3D',
      home_3d_title: 'مجسّم مساحة العمل والطاقة والإنترنت',
      home_3d_caption: 'الوضع الحالي: معاينة المساحة — الطاقة الشمسية والإنترنت نشطان (بيانات تجريبية).',
      hub_solar_btn: 'حالة الطاقة الشمسية',
      hub_router_btn: 'حالة الإنترنت',
      hub_explore_btn: 'استكشف المقاعد 3D',
      cam_overview: 'نظرة شاملة',
      cam_quiet: 'ركن المقاعد الفردية',
      cam_team: 'طاولة الفرق',
      cam_power: 'نقطة الطاقة والإنترنت',
      space_3d_title: 'استكشف توزيع مناطق العمل والمقاعد',
      zone_title: 'مساحة العمل المشتركة',
      zone_status_ready: 'جاهز للاستكشاف',
      seat_details_title: 'تفاصيل المقعد المحدد (Demo)',
      badge_available: 'متاح الآن',
      status_present: 'حاضر الآن',
    },
    en: {
      tagline: 'Your space. Your time. Your impact.',
      nav_home: 'Home',
      nav_about: 'About',
      nav_spaces: 'Spaces & Initiatives',
      nav_features: 'Features',
      nav_how: 'How it works',
      nav_contact: 'Contact',
      login: 'Log in',
      get_started: 'Get started',
      register_space: 'List your space',
      dash_nav_overview: 'Dashboard',
      home_3d_sub: 'Interactive 3D',
      home_3d_title: 'Workspace, Power & Internet Model',
      home_3d_caption: 'Current mode: Workspace preview — solar & fiber active (demo data).',
      hub_solar_btn: 'Solar Status',
      hub_router_btn: 'Internet Status',
      hub_explore_btn: 'Explore 3D Seats',
      cam_overview: 'Overview',
      cam_quiet: 'Quiet Seats',
      cam_team: 'Team Table',
      cam_power: 'Power & Fiber Hub',
      space_3d_title: 'Explore Zones & Seat Layout',
      zone_title: 'Shared Workspace',
      zone_status_ready: 'Ready to explore',
      seat_details_title: 'Selected Seat Details (Demo)',
      badge_available: 'Available Now',
      status_present: 'Present Now',
    },
  };

  function applyLang(lang) {
    const safe = lang === 'en' ? 'en' : 'ar';
    document.documentElement.lang = safe;
    document.documentElement.dir = safe === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem(LANG_KEY, safe);

    const dict = DICT[safe];
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = dict[k];
    });

    const toggle = document.getElementById('lang-toggle');
    if (toggle) toggle.textContent = safe === 'ar' ? 'EN' : 'AR';

    window.dispatchEvent(new CustomEvent('workspot:langchange', { detail: { lang: safe } }));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem(LANG_KEY) || 'ar';
    applyLang(saved);
    document.getElementById('lang-toggle')?.addEventListener('click', () => {
      applyLang(document.documentElement.lang === 'ar' ? 'en' : 'ar');
    });

    document.querySelectorAll('.toggle-unit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const badge = btn.closest('.unit-box')?.querySelector('.badge-status');
        if (!badge) return;
        const isFree = badge.classList.contains('st-free');
        badge.classList.toggle('st-free', !isFree);
        badge.classList.toggle('st-busy', isFree);
        const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
        badge.textContent = isFree ? DICT[lang].status_present : DICT[lang].badge_available;
      });
    });

    const initForm = document.getElementById('add-initiative-form');
    initForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = document.getElementById('init-title')?.value.trim();
      const type = document.getElementById('init-type')?.value;
      const time = document.getElementById('init-time')?.value.trim();
      const tbody = document.getElementById('initiatives-tbody');
      if (!title || !time || !tbody) return;
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${title}</td><td>${type}</td><td>${time}</td>`;
      tbody.prepend(tr);
      initForm.reset();
    });
  });
})();