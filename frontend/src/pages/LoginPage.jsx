import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const handlePreviewLogin = () => {
    login('dummy-token', { name: 'Ce Aydin', email: 'pemilik@bananettes.id' });
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-bg p-4">
      <div className="bg-neutral-surface border border-neutral-border rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
        <h1 className="text-heading-2 text-brand-secondary">
          Login Bananettes SPK
        </h1>
        <p className="text-body-regular text-text-muted">
          Halaman placeholder sebelum slicing form login lengkap.
        </p>
        <button
          type="button"
          onClick={handlePreviewLogin}
          className="w-full bg-brand-secondary text-white text-body-medium rounded-xl px-5 py-3 cursor-pointer hover:opacity-90 transition-opacity"
        >
          Masuk (Mode Preview Layout)
        </button>
      </div>
    </div>
  );
}