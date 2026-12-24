import { createApp, ref, computed } from 'https://unpkg.com/vue@3/dist/vue.esm-browser.prod.js';
const STORAGE_SEATS_KEY = 'workspot_seats_v1';

const FALLBACK_SEATS = [
  { id: 'A-01', zoneKey: 'quiet', status: 'free', powerKey: 'solar' },
  { id: 'A-02', zoneKey: 'quiet', status: 'booked', powerKey: 'solar' },
  { id: 'B-01', zoneKey: 'team', status: 'free', powerKey: 'solar' },
  { id: 'B-02', zoneKey: 'team', status: 'lowPower', powerKey: 'battery' },
  { id: 'C-01', zoneKey: 'power', status: 'free', powerKey: 'solar' },
  { id: 'C-02', zoneKey: 'quiet', status: 'free', powerKey: 'solar' },
];

const I18N = {
  ar: {
    title: 'قائمة المقاعد السريعة',
    all: 'الكل',
    free: 'متاح',
    busy: 'غير متاح',
    show3d: 'تحديد في الـ 3D',
    zones: {
      quiet: 'منطقة الهدوء',
      team: 'طاولة الفرق',
      power: 'نقطة الطاقة والإنترنت',
    },
  },
  en: {
    title: 'Quick Seat Filter',
    all: 'All',
    free: 'Available',
    busy: 'Not available',
    show3d: 'Locate in 3D',
    zones: {
      quiet: 'Quiet Zone',
      team: 'Team Table',
      power: 'Power & Internet Hub',
    },
  },
};

function readSeats() {
  try {
    const raw = localStorage.getItem(STORAGE_SEATS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) && parsed.length ? parsed : FALLBACK_SEATS;
  } catch {
    return FALLBACK_SEATS;
  }
}

const root = document.getElementById('vue-seats-widget');
if (root) {
  createApp({
    setup() {
      const lang = ref(document.documentElement.lang === 'en' ? 'en' : 'ar');
      const filter = ref('all');
      const seats = ref(readSeats());
      const selectedId = ref(seats.value[0]?.id || 'A-01');

      const t = computed(() => I18N[lang.value] || I18N.ar);
      const freeCount = computed(() => seats.value.filter((s) => s.status === 'free').length);
      const busyCount = computed(() => seats.value.length - freeCount.value);

      const filteredSeats = computed(() => {
        if (filter.value === 'free') return seats.value.filter((s) => s.status === 'free');
        if (filter.value === 'busy') return seats.value.filter((s) => s.status !== 'free');
        return seats.value;
      });

      const selectSeat = (id) => {
        selectedId.value = id;
        window.dispatchEvent(new CustomEvent('workspot:select-seat', { detail: { id } }));
      };

      window.addEventListener('workspot:langchange', (e) => {
        lang.value = e.detail?.lang === 'en' ? 'en' : 'ar';
      });

      window.addEventListener('workspot:seats-updated', (e) => {
        if (Array.isArray(e.detail?.seats)) seats.value = [...e.detail.seats];
      });

      return {
        filter,
        seats,
        selectedId,
        t,
        freeCount,
        busyCount,
        filteredSeats,
        selectSeat,
      };
    },
  }).mount(root);
}