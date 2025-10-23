import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// Config Firebase
const firebaseConfig = {
  apiKey: "AIzaSyDZWq-f4_YI-wrFSAfD7D1luuS81S8lclc",
  authDomain: "dharma-ai-ca2f5.firebaseapp.com",
  projectId: "dharma-ai-ca2f5",
  storageBucket: "dharma-ai-ca2f5.firebasestorage.app",
  messagingSenderId: "169380650333",
  appId: "1:169380650333:web:263d507444b1354dcc9cb4"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Export services
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app); // ✅ INI YANG KURANG!
export const storage = getStorage(app);