export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-neutral-bg px-4 py-10">
      <section className="w-full max-w-md bg-neutral-surface border border-neutral-border rounded-2xl p-6 md:p-8 space-y-3 text-center">
        <h1 className="text-heading-1 text-brand-secondary">
          Masuk ke Bananettes SPK
        </h1>
        <p className="text-body-regular text-text-muted">
          Halaman autentikasi pemilik toko untuk mengakses Sistem Pendukung
          Keputusan produksi harian Bananettes.
        </p>
      </section>
    </main>
  );
}
