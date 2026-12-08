// Pemetaan ketat route backend (Kontrak API v1.4) ke route aktual React Router di App.jsx.
// Route '/panduan' belum memiliki halaman di App.jsx sehingga diabaikan secara aman agar tidak 404.
const ALLOWED_NAVIGATION_ROUTES = {
  '/dashboard': '/',
  '/riwayat-prediksi': '/riwayat',
  '/prediksi': '/prediksi',
  '/data-penjualan': '/data-penjualan',
};

export function resolveAssistantNavigation(navigation) {
  if (!navigation || typeof navigation !== 'object') {
    return null;
  }

  const rawRoute =
    typeof navigation.route === 'string' ? navigation.route.trim() : '';
  if (
    !rawRoute ||
    !Object.prototype.hasOwnProperty.call(ALLOWED_NAVIGATION_ROUTES, rawRoute)
  ) {
    return null;
  }

  const targetPath = ALLOWED_NAVIGATION_ROUTES[rawRoute];
  const rawLabel =
    typeof navigation.label === 'string' ? navigation.label.trim() : '';

  return {
    to: targetPath,
    label: rawLabel || 'Buka Halaman Terkait',
  };
}
