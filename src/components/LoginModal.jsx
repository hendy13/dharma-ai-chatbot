import { useState } from 'react';
import { signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { X, Mail } from 'lucide-react';

export default function LoginModal({ onClose, onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignup, setIsSignup] = useState(false);

  const handleGoogleLogin = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      onLoginSuccess(result.user);
    } catch (error) {
      alert('Login gagal: ' + error.message);
    }
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    try {
      const result = isSignup
        ? await createUserWithEmailAndPassword(auth, email, password)
        : await signInWithEmailAndPassword(auth, email, password);
      onLoginSuccess(result.user);
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <X size={20} />
        </button>
        
        <h2>Login ke Dharma AI</h2>
        <p>Simpan riwayat chat Anda dengan login</p>

        <button className="google-login-btn" onClick={handleGoogleLogin}>
          <img src="https://www.google.com/favicon.ico" alt="Google" width="20" />
          <span>Login dengan Google</span>
        </button>

        <div className="divider">atau</div>

        <form onSubmit={handleEmailLogin}>
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button type="submit" className="email-login-btn">
            <Mail size={18} />
            <span>{isSignup ? 'Daftar' : 'Login'} dengan Email</span>
          </button>
        </form>

        <button className="toggle-signup" onClick={() => setIsSignup(!isSignup)}>
          {isSignup ? 'Sudah punya akun? Login' : 'Belum punya akun? Daftar'}
        </button>

        <button className="guest-continue" onClick={onClose}>
          Lanjutkan tanpa login
        </button>
      </div>
    </div>
  );
}