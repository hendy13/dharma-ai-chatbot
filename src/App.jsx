import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { Send, Moon, Sun, Plus, Trash2, MessageSquare, Menu, X, Search, Upload, File, FolderOpen, User, LogOut, Mic, MicOff, Copy, RefreshCw, Smile, Loader } from 'lucide-react';
import { auth, googleProvider, db } from './firebase';
import { signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { collection, addDoc, updateDoc, deleteDoc, doc, getDocs, query, where, orderBy, onSnapshot } from 'firebase/firestore';

// Avatar expressions
const AVATARS = {
  neutral: '😊',
  thinking: '🤔',
  happy: '😄',
  error: '😅'
};

// Background patterns
const BG_PATTERNS = {
  whatsapp: { light: '#e5ddd5', dark: '#0b141a', name: 'WhatsApp' },
  geometric: { light: '#f0f0f0', dark: '#1a1a1a', name: 'Geometric' },
  dots: { light: '#f5f5f5', dark: '#1e1e1e', name: 'Dots' }
};

// Common emojis
const EMOJIS = ['😊', '😂', '❤️', '👍', '🎉', '✨', '🔥', '💯', '😍', '🤔', '😎', '🙏', '💪', '👏', '🚀', '⭐'];

// Rate limiter
class RateLimiter {
  constructor(maxRequests, timeWindow) {
    this.maxRequests = maxRequests;
    this.timeWindow = timeWindow;
    this.requests = [];
  }
  canMakeRequest() {
    const now = Date.now();
    this.requests = this.requests.filter(time => now - time < this.timeWindow);
    return this.requests.length < this.maxRequests;
  }
  addRequest() {
    this.requests.push(Date.now());
  }
  getTimeUntilNextRequest() {
    if (this.requests.length === 0) return 0;
    const oldestRequest = Math.min(...this.requests);
    return Math.max(0, this.timeWindow - (Date.now() - oldestRequest));
  }
}

// ChatMessage Component
function ChatMessage({ message, isUser, onCopy, onRegenerate }) {
  const [showActions, setShowActions] = useState(false);

  return (
    <div 
      className={`message ${isUser ? 'user-message' : 'bot-message'}`}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      {!isUser && (
        <div className="avatar">{message.avatarExpression}</div>
      )}
      <div className="message-wrapper">
        <div className="message-content">
          {message.isTyping ? (
            <div className="typing-indicator">
              <span></span><span></span><span></span>
            </div>
          ) : message.isImage ? (
            <img src={message.text} alt="Uploaded" className="uploaded-image" />
          ) : (
            <div className="markdown-content">
              <ReactMarkdown>{message.text}</ReactMarkdown>
            </div>
          )}
        </div>
        {!isUser && !message.isTyping && showActions && (
          <div className="message-actions">
            <button onClick={() => onCopy(message.text)} title="Copy">
              <Copy size={14} />
            </button>
            <button onClick={() => onRegenerate()} title="Regenerate">
              <RefreshCw size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Voice Input Component
function VoiceInput({ onTranscript, isListening, onToggle }) {
  return (
    <button 
      className={`voice-btn ${isListening ? 'listening' : ''}`}
      onClick={onToggle}
      title={isListening ? 'Stop recording' : 'Start voice input'}
    >
      {isListening ? <MicOff size={20} /> : <Mic size={20} />}
    </button>
  );
}

// Emoji Picker Component
function EmojiPicker({ onSelect, isOpen, onToggle }) {
  if (!isOpen) return (
    <button className="emoji-btn" onClick={onToggle} title="Add emoji">
      <Smile size={20} />
    </button>
  );

  return (
    <div className="emoji-picker">
      <div className="emoji-picker-header">
        <span>Pilih Emoji</span>
        <button onClick={onToggle}><X size={16} /></button>
      </div>
      <div className="emoji-grid">
        {EMOJIS.map((emoji, idx) => (
          <button key={idx} onClick={() => { onSelect(emoji); onToggle(); }}>
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

// ChatInput Component
function ChatInput({ onSend, isLoading, onFileUpload, rateLimiter }) {
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [recognition, setRecognition] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();
      recog.continuous = false;
      recog.interimResults = false;
      recog.lang = 'id-ID';
      recog.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setInput(prev => prev + ' ' + transcript);
        setIsListening(false);
      };
      recog.onerror = () => setIsListening(false);
      recog.onend = () => setIsListening(false);
      setRecognition(recog);
    }
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      if (!rateLimiter.canMakeRequest()) {
        const waitTime = Math.ceil(rateLimiter.getTimeUntilNextRequest() / 1000);
        alert(`⏱️ Tunggu ${waitTime} detik lagi. Max 10 pesan/menit.`);
        return;
      }
      onSend(input);
      setInput('');
      rateLimiter.addRequest();
    }
  };

  const toggleVoice = () => {
    if (!recognition) {
      alert('Browser tidak support voice input. Gunakan Chrome/Edge.');
      return;
    }
    if (isListening) {
      recognition.stop();
    } else {
      recognition.start();
      setIsListening(true);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (e) => {
          onFileUpload({ name: file.name, type: 'image', content: e.target.result });
        };
        reader.readAsDataURL(file);
      } else if (file.type === 'text/plain') {
        const text = await file.text();
        onFileUpload({ name: file.name, type: 'text', content: text });
      } else {
        alert('Format didukung: Gambar (JPG, PNG) dan Text (.txt)');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  return (
    <div className="chat-input-wrapper">
      <input ref={fileInputRef} type="file" accept="image/*,.txt" onChange={handleFileChange} style={{ display: 'none' }} />
      <button className="upload-btn" onClick={() => fileInputRef.current?.click()} disabled={isLoading}>
        <Upload size={20} />
      </button>
      <VoiceInput isListening={isListening} onToggle={toggleVoice} />
      <div className="emoji-picker-wrapper">
        <EmojiPicker isOpen={showEmojiPicker} onToggle={() => setShowEmojiPicker(!showEmojiPicker)} onSelect={(e) => setInput(prev => prev + e)} />
      </div>
      <form onSubmit={handleSubmit} className="chat-input">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isListening ? "🎤 Mendengarkan..." : "Tanya apa saja ke Dharma AI..."}
          disabled={isLoading || isListening}
        />
        <button type="submit" disabled={isLoading || !input.trim()}>
          <Send size={20} />
        </button>
      </form>
    </div>
  );
}

// Login Modal
function LoginModal({ onClose }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignup, setIsSignup] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setError('');
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (error) {
      setError('Login gagal: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError('');
      if (isSignup) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      onClose();
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}><X size={20} /></button>
        <h2>🚀 {isSignup ? 'Daftar' : 'Login'} Dharma AI</h2>
        <p>Simpan chat Anda di cloud & akses dari mana saja</p>

        {error && <div className="error-message">{error}</div>}

        <button className="google-login-btn" onClick={handleGoogleLogin} disabled={loading}>
          {loading ? <Loader size={20} className="spin" /> : '🔵'} Login dengan Google
        </button>

        <div className="divider"><span>atau</span></div>

        <form onSubmit={handleEmailAuth}>
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input type="password" placeholder="Password (min 6 karakter)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          <button type="submit" className="email-login-btn" disabled={loading}>
            {loading ? <Loader size={18} className="spin" /> : isSignup ? 'Daftar' : 'Login'}
          </button>
        </form>

        <button className="toggle-signup" onClick={() => setIsSignup(!isSignup)}>
          {isSignup ? 'Sudah punya akun? Login' : 'Belum punya akun? Daftar'}
        </button>

        <button className="guest-btn" onClick={onClose}>
          Lanjutkan sebagai Guest (tanpa login)
        </button>
      </div>
    </div>
  );
}

// Library Component
function Library({ files, onFileClick }) {
  if (files.length === 0) {
    return (
      <div className="library-empty">
        <FolderOpen size={40} />
        <p>Belum ada file yang diupload</p>
      </div>
    );
  }

  return (
    <div className="library-list">
      {files.map((file) => (
        <div key={file.id} className="library-item" onClick={() => onFileClick(file)}>
          <File size={16} />
          <div className="file-info">
            <p className="file-name">{file.name}</p>
            <p className="file-date">{new Date(file.date).toLocaleDateString('id-ID')}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// Settings Modal
function SettingsModal({ onClose, currentPattern, onPatternChange, darkMode }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}><X size={20} /></button>
        <h2>⚙️ Pengaturan</h2>
        <div className="settings-section">
          <h3>Background Pattern</h3>
          <div className="pattern-grid">
            {Object.entries(BG_PATTERNS).map(([key, pattern]) => (
              <button key={key} className={`pattern-btn ${currentPattern === key ? 'active' : ''}`} onClick={() => onPatternChange(key)}>
                <div className="pattern-preview" style={{ background: darkMode ? pattern.dark : pattern.light }} />
                <span>{pattern.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Main App
export default function App() {
  const [user, setUser] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [currentConvId, setCurrentConvId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('chats');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [bgPattern, setBgPattern] = useState('whatsapp');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [rateLimiter] = useState(new RateLimiter(10, 60000));
  const [syncStatus, setSyncStatus] = useState('synced');
  const chatContainerRef = useRef(null);

  // GANTI dengan API key Gemini Anda yang REAL!
  const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || 'AIzaSyCn10qNsjc0N4M0ASrLtUXD22MbNGbXSOg';
  const API_URL = `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${API_KEY}`;

  const currentConv = conversations.find(c => c.id === currentConvId);
  const messages = currentConv?.messages || [];

  // Auth state listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        loadUserConversations(currentUser.uid);
      } else {
        loadGuestConversations();
      }
    });
    return () => unsubscribe();
  }, []);

  // Load conversations from Firestore
  const loadUserConversations = async (userId) => {
    try {
      setSyncStatus('syncing');
      const q = query(
        collection(db, 'conversations'),
        where('userId', '==', userId),
        orderBy('createdAt', 'desc')
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const convs = snapshot.docs.map(doc => ({
          id: doc.id,
          firestoreId: doc.id,
          ...doc.data(),
          createdAt: doc.data().createdAt?.toDate(),
          messages: doc.data().messages?.map(m => ({
            ...m,
            timestamp: m.timestamp?.toDate() || new Date()
          })) || []
        }));
        
        setConversations(convs);
        if (convs.length > 0 && !currentConvId) {
          setCurrentConvId(convs[0].id);
        } else if (convs.length === 0) {
          createNewChat();
        }
        setSyncStatus('synced');
      });

      return unsubscribe;
    } catch (error) {
      console.error('Error loading conversations:', error);
      setSyncStatus('error');
    }
  };

  // Load guest conversations from localStorage
  const loadGuestConversations = () => {
    const saved = localStorage.getItem('guestConversations');
    if (saved) {
      const convs = JSON.parse(saved);
      setConversations(convs);
      if (convs.length > 0) {
        setCurrentConvId(convs[0].id);
      }
    } else {
      createNewChat();
    }
  };

  // Auto scroll
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  // Save guest conversations to localStorage
  useEffect(() => {
    if (!user && conversations.length > 0) {
      localStorage.setItem('guestConversations', JSON.stringify(conversations));
    }
  }, [conversations, user]);

  // Load preferences
  useEffect(() => {
    const savedPattern = localStorage.getItem('dharmaBgPattern');
    const savedDarkMode = localStorage.getItem('dharmaDarkMode');
    const savedFiles = localStorage.getItem('dharmaFiles');
    if (savedPattern) setBgPattern(savedPattern);
    if (savedDarkMode) setDarkMode(savedDarkMode === 'true');
    if (savedFiles) setUploadedFiles(JSON.parse(savedFiles));
  }, []);

  useEffect(() => {
    localStorage.setItem('dharmaBgPattern', bgPattern);
  }, [bgPattern]);

  useEffect(() => {
    localStorage.setItem('dharmaDarkMode', darkMode);
    document.body.classList.toggle('dark-mode', darkMode);
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('dharmaFiles', JSON.stringify(uploadedFiles));
  }, [uploadedFiles]);

  // Create new chat
  const createNewChat = async () => {
    const newConv = {
      id: Date.now().toString(),
      title: 'Chat Baru',
      messages: [{
        text: "Halo! Saya Dharma AI, asisten virtual cerdas Anda. Ada yang bisa saya bantu?",
        isUser: false,
        avatarExpression: AVATARS.happy,
        timestamp: new Date()
      }],
      createdAt: new Date(),
      userId: user?.uid || 'guest'
    };

    if (user) {
      try {
        setSyncStatus('syncing');
        const docRef = await addDoc(collection(db, 'conversations'), {
          ...newConv,
          userId: user.uid
        });
        newConv.firestoreId = docRef.id;
        setSyncStatus('synced');
      } catch (error) {
        console.error('Error creating conversation:', error);
        setSyncStatus('error');
      }
    }

    setConversations(prev => [newConv, ...prev]);
    setCurrentConvId(newConv.id);
  };

  // Update conversation in Firestore
  const updateConversation = async (convId, updates) => {
    const conv = conversations.find(c => c.id === convId);
    if (!conv) return;

    setConversations(prev => prev.map(c => 
      c.id === convId ? { ...c, ...updates } : c
    ));

    if (user && conv.firestoreId) {
      try {
        setSyncStatus('syncing');
        await updateDoc(doc(db, 'conversations', conv.firestoreId), updates);
        setSyncStatus('synced');
      } catch (error) {
        console.error('Error updating conversation:', error);
        setSyncStatus('error');
      }
    }
  };

  // Delete conversation
  const deleteConversation = async (convId, e) => {
    e.stopPropagation();
    
    const conv = conversations.find(c => c.id === convId);
    
    if (user && conv?.firestoreId) {
      try {
        await deleteDoc(doc(db, 'conversations', conv.firestoreId));
      } catch (error) {
        console.error('Error deleting conversation:', error);
      }
    }

    setConversations(prev => {
      const filtered = prev.filter(c => c.id !== convId);
      if (currentConvId === convId && filtered.length > 0) {
        setCurrentConvId(filtered[0].id);
      } else if (filtered.length === 0) {
        createNewChat();
      }
      return filtered;
    });
  };

  // Send message
  const sendMessage = async (userInput, isRegenerate = false) => {
    if (!currentConvId) return;

    let updatedMessages = [...messages];

    if (!isRegenerate) {
      if (currentConv?.title === 'Chat Baru') {
        const title = userInput.length > 30 ? userInput.substring(0, 30) + '...' : userInput;
        await updateConversation(currentConvId, { title });
      }

      const userMessage = {
        text: userInput,
        isUser: true,
        timestamp: new Date()
      };
      updatedMessages.push(userMessage);
      await updateConversation(currentConvId, { messages: updatedMessages });
    }

    setIsLoading(true);
    const loadingMessage = {
      text: '',
      isUser: false,
      isTyping: true,
      avatarExpression: AVATARS.thinking,
      timestamp: new Date()
    };
    updatedMessages.push(loadingMessage);
    await updateConversation(currentConvId, { messages: updatedMessages });

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ 
            parts: [{ 
              text: `Kamu adalah Dharma AI, asisten virtual yang cerdas dan ramah. Jawab dengan format rapi menggunakan markdown. Pertanyaan: ${userInput}`
            }] 
          }]
        })
      });

      if (!response.ok) throw new Error('API Error');

      const data = await response.json();
      const botReply = data.candidates[0].content.parts[0].text;

      let displayedText = '';
      const words = botReply.split(' ');
      
      for (let i = 0; i < words.length; i++) {
        displayedText += words[i] + ' ';
        updatedMessages[updatedMessages.length - 1] = {
          text: displayedText,
          isUser: false,
          isTyping: false,
          avatarExpression: AVATARS.happy,
          timestamp: new Date()
        };
        await updateConversation(currentConvId, { messages: [...updatedMessages] });
        await new Promise(resolve => setTimeout(resolve, 30));
      }

    } catch (error) {
      updatedMessages[updatedMessages.length - 1] = {
        text: "Maaf, terjadi kesalahan. Pastikan API key Gemini valid di file .env",
        isUser: false,
        isTyping: false,
        avatarExpression: AVATARS.error,
        timestamp: new Date()
      };
      await updateConversation(currentConvId, { messages: updatedMessages });
    } finally {
      setIsLoading(false);
    }
  };

  const copyMessage = (text) => {
    navigator.clipboard.writeText(text);
    alert('✅ Pesan berhasil dicopy!');
  };

  const regenerateResponse = () => {
    if (messages.length < 2) return;
    const lastUserMsg = [...messages].reverse().find(m => m.isUser);
    if (lastUserMsg) {
      const newMessages = messages.slice(0, -1);
      updateConversation(currentConvId, { messages: newMessages });
      setTimeout(() => sendMessage(lastUserMsg.text, true), 100);
    }
  };

  const handleFileUpload = (fileData) => {
    const file = { ...fileData, date: new Date(), id: Date.now() };
    setUploadedFiles(prev => [...prev, file]);
    
    if (fileData.type === 'image') {
      const fileMessage = {
        text: fileData.content,
        isUser: true,
        isImage: true,
        timestamp: new Date()
      };
      updateConversation(currentConvId, { messages: [...messages, fileMessage] });
      sendMessage(`Tolong jelaskan apa yang ada di gambar ini: ${fileData.name}`);
    } else {
      sendMessage(`File "${fileData.name}" berisi:\n\n${fileData.content.substring(0, 500)}...\n\nTolong rangkum isi file ini.`);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setConversations([]);
      setCurrentConvId(null);
      createNewChat();
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const exportChat = () => {
    const content = messages.map(m => 
      `${m.isUser ? 'You' : 'Dharma AI'}: ${m.text}`
    ).join('\n\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat-${currentConv?.title || 'export'}-${Date.now()}.txt`;
    a.click();
  };

  return (
    <div 
      className={`app ${darkMode ? 'dark' : ''}`}
      onClick={(e) => {
        // Tutup sidebar jika klik di luar sidebar (overlay)
        if (window.innerWidth <= 1024 && sidebarOpen && !e.target.closest('.sidebar') && !e.target.closest('.toggle-sidebar-btn')) {
          setSidebarOpen(false);
        }
      }}
    >
      {/* Sidebar */}
      <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebar-header">
          <button className="new-chat-btn" onClick={createNewChat}>
            <Plus size={18} /> <span>Chat Baru</span>
          </button>
          {syncStatus === 'syncing' && (
            <div className="sync-status">
              <Loader size={14} className="spin" /> Syncing...
            </div>
          )}
        </div>

        <div className="sidebar-tabs">
          <button className={activeTab === 'chats' ? 'active' : ''} onClick={() => setActiveTab('chats')}>
            <MessageSquare size={18} /> <span>Chats</span>
          </button>
          <button className={activeTab === 'library' ? 'active' : ''} onClick={() => setActiveTab('library')}>
            <FolderOpen size={18} /> <span>Library</span>
          </button>
          <button className={activeTab === 'search' ? 'active' : ''} onClick={() => setActiveTab('search')}>
            <Search size={18} /> <span>Search</span>
          </button>
        </div>

        <div className="sidebar-content">
          {activeTab === 'chats' && (
            <div className="conversations-list">
              {conversations.map(conv => (
                <div key={conv.id} className={`conversation-item ${conv.id === currentConvId ? 'active' : ''}`} onClick={() => {
                  setCurrentConvId(conv.id);
                  // Auto-close sidebar di mobile setelah pilih chat
                  if (window.innerWidth <= 1024) {
                    setSidebarOpen(false);
                  }
                }}>
                  <MessageSquare size={16} />
                  <span className="conv-title">{conv.title}</span>
                  <button className="delete-btn" onClick={(e) => deleteConversation(conv.id, e)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'library' && (
            <Library 
              files={uploadedFiles} 
              onFileClick={(file) => {
                setActiveTab('chats');
                sendMessage(`Tolong jelaskan tentang file: ${file.name}`);
                if (window.innerWidth <= 1024) {
                  setSidebarOpen(false);
                }
              }}
            />
          )}

          {activeTab === 'search' && (
            <div className="search-section">
              <div className="search-input">
                <Search size={16} />
                <input type="text" placeholder="Cari percakapan..." />
              </div>
            </div>
          )}
        </div>

        <div className="sidebar-footer">
          {user ? (
            <div className="user-profile">
              <div className="user-avatar">{user.photoURL ? <img src={user.photoURL} alt="Avatar" /> : '👤'}</div>
              <div className="user-info">
                <p>{user.displayName || user.email}</p>
                <button onClick={handleLogout}><LogOut size={14} /> Logout</button>
              </div>
            </div>
          ) : (
            <button className="login-btn" onClick={() => setShowLoginModal(true)}>
              <User size={18} /> <span>Login untuk Sync</span>
            </button>
          )}
          <button className="settings-btn" onClick={() => setShowSettings(true)}>
            ⚙️ Pengaturan
          </button>
        </div>
      </div>

      {/* Main Chat */}
      <div className="main-content">
        <div className="chat-header">
          <div className="header-left">
            <button className="toggle-sidebar-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="bot-avatar-header">{AVATARS.happy}</div>
            <div>
              <h1>Dharma AI</h1>
              <p>{user ? `Welcome, ${user.displayName || 'User'}` : 'Guest Mode - Login untuk sync'}</p>
            </div>
          </div>
          <div className="header-actions">
            <button onClick={exportChat} className="btn-export" title="Export chat">📄</button>
            <button onClick={() => setDarkMode(!darkMode)} className="btn-theme">
              {darkMode ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>
        </div>

        <div className={`chat-messages pattern-${bgPattern}`} ref={chatContainerRef}>
          {messages.map((msg, index) => (
            <ChatMessage 
              key={`${currentConvId}-${index}-${msg.timestamp}`}
              message={msg} 
              isUser={msg.isUser}
              onCopy={copyMessage}
              onRegenerate={regenerateResponse}
            />
          ))}
        </div>

        <ChatInput onSend={sendMessage} isLoading={isLoading} onFileUpload={handleFileUpload} rateLimiter={rateLimiter} />
      </div>

      {showLoginModal && <LoginModal onClose={() => setShowLoginModal(false)} />}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} currentPattern={bgPattern} onPatternChange={setBgPattern} darkMode={darkMode} />}

      <style>{`
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }

        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          min-height: 100vh;
          transition: all 0.3s ease;
        }

        body.dark-mode {
          background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
        }

        .app {
          width: 100vw;
          height: 100vh;
          display: flex;
          overflow: hidden;
        }

        .sidebar {
          width: 300px;
          background: rgba(255, 255, 255, 0.95);
          border-right: 1px solid #e0e0e0;
          display: flex;
          flex-direction: column;
          transition: margin-left 0.3s ease;
          position: relative;
          z-index: 10;
        }

        .dark .sidebar {
          background: #1e1e1e;
          border-right-color: #333;
        }

        .sidebar.closed {
          margin-left: -300px;
        }

        .sidebar-header {
          padding: 15px;
          border-bottom: 1px solid #e0e0e0;
        }

        .dark .sidebar-header {
          border-bottom-color: #333;
        }

        .new-chat-btn {
          width: 100%;
          padding: 10px 14px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          border: none;
          border-radius: 8px;
          color: white;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          justify-content: center;
          transition: transform 0.2s ease;
        }

        .new-chat-btn:hover {
          transform: scale(1.02);
        }

        .sync-status {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 8px;
          font-size: 11px;
          color: #667eea;
          justify-content: center;
        }

        .spin {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .sidebar-tabs {
          display: flex;
          padding: 10px;
          gap: 5px;
          border-bottom: 1px solid #e0e0e0;
        }

        .dark .sidebar-tabs {
          border-bottom-color: #333;
        }

        .sidebar-tabs button {
          flex: 1;
          padding: 8px;
          background: transparent;
          border: none;
          border-radius: 6px;
          color: #666;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
          font-size: 11px;
          font-weight: 500;
          transition: all 0.2s;
        }

        .dark .sidebar-tabs button {
          color: #aaa;
        }

        .sidebar-tabs button:hover {
          background: #f0f0f0;
          color: #333;
        }

        .dark .sidebar-tabs button:hover {
          background: #2a2a2a;
          color: #fff;
        }

        .sidebar-tabs button.active {
          background: #667eea;
          color: white;
        }

        .sidebar-content {
          flex: 1;
          overflow-y: auto;
          padding: 10px;
        }

        .conversations-list {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .conversation-item {
          padding: 10px;
          border-radius: 8px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 10px;
          transition: all 0.2s ease;
          color: #333;
        }

        .dark .conversation-item {
          color: #fff;
        }

        .conversation-item:hover {
          background: #f0f0f0;
        }

        .dark .conversation-item:hover {
          background: #2a2a2a;
        }

        .conversation-item.active {
          background: #667eea;
          color: white;
        }

        .conv-title {
          flex: 1;
          font-size: 13px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .delete-btn {
          background: none;
          border: none;
          color: inherit;
          cursor: pointer;
          padding: 4px;
          opacity: 0;
          transition: opacity 0.2s ease;
        }

        .conversation-item:hover .delete-btn {
          opacity: 0.7;
        }

        .delete-btn:hover {
          opacity: 1 !important;
          color: #ff4444 !important;
        }

        /* Library Styles */
        .library-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 40px 20px;
          color: #999;
          text-align: center;
          gap: 12px;
        }

        .library-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .library-item {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px;
          background: #f9f9f9;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .dark .library-item {
          background: #2a2a2a;
          color: #fff;
        }

        .library-item:hover {
          background: #667eea;
          color: white;
        }

        .file-info {
          flex: 1;
        }

        .file-name {
          font-size: 13px;
          font-weight: 500;
          margin-bottom: 2px;
        }

        .file-date {
          font-size: 11px;
          opacity: 0.7;
        }

        /* Search Section */
        .search-section {
          padding: 10px 0;
        }

        .search-input {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px;
          background: #f5f5f5;
          border-radius: 8px;
        }

        .dark .search-input {
          background: #2a2a2a;
        }

        .search-input input {
          flex: 1;
          border: none;
          background: transparent;
          outline: none;
          font-size: 14px;
          color: inherit;
        }

        .sidebar-footer {
          padding: 10px;
          border-top: 1px solid #e0e0e0;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .dark .sidebar-footer {
          border-top-color: #333;
        }

        .user-profile {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px;
          background: #f5f5f5;
          border-radius: 8px;
        }

        .dark .user-profile {
          background: #2a2a2a;
        }

        .user-avatar {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: #667eea;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
          overflow: hidden;
        }

        .user-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .user-info {
          flex: 1;
        }

        .user-info p {
          font-size: 13px;
          font-weight: 600;
          margin-bottom: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          color: #333;
        }

        .dark .user-info p {
          color: #fff;
        }

        .user-info button {
          background: none;
          border: none;
          color: #666;
          cursor: pointer;
          font-size: 11px;
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 0;
        }

        .dark .user-info button {
          color: #aaa;
        }

        .user-info button:hover {
          color: #667eea;
        }

        .login-btn, .settings-btn {
          width: 100%;
          padding: 10px;
          background: #f5f5f5;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-size: 14px;
          transition: all 0.2s;
          display: flex;
          align-items: center;
          gap: 8px;
          justify-content: center;
          color: #333;
          font-weight: 500;
        }

        .dark .login-btn, .dark .settings-btn {
          background: #2a2a2a;
          color: #fff;
        }

        .login-btn:hover, .settings-btn:hover {
          background: #667eea;
          color: white;
        }

        .main-content {
          flex: 1;
          display: flex;
          flex-direction: column;
          background: white;
        }

        .dark .main-content {
          background: #2a2a2a;
          color: #fff;
        }

        .chat-header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 12px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }

        .header-left {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .toggle-sidebar-btn {
          background: rgba(255,255,255,0.2);
          border: none;
          color: white;
          padding: 8px;
          border-radius: 8px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.2s;
        }

        .toggle-sidebar-btn:hover {
          background: rgba(255,255,255,0.3);
        }

        .bot-avatar-header {
          font-size: 32px;
          animation: bounce 2s infinite;
        }

        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }

        .chat-header h1 {
          font-size: 20px;
          margin: 0;
        }

        .chat-header p {
          font-size: 11px;
          opacity: 0.9;
          margin: 0;
        }

        .header-actions {
          display: flex;
          gap: 8px;
        }

        .btn-theme, .btn-export {
          background: rgba(255,255,255,0.2);
          border: none;
          padding: 8px;
          border-radius: 8px;
          color: white;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.2s;
          font-size: 16px;
        }

        .btn-theme:hover, .btn-export:hover {
          background: rgba(255,255,255,0.3);
        }

        .chat-messages {
          flex: 1;
          overflow-y: auto;
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 15px;
        }

        .chat-messages.pattern-whatsapp {
          background: #e5ddd5;
          background-image: 
            repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(255,255,255,.05) 10px, rgba(255,255,255,.05) 20px),
            repeating-linear-gradient(-45deg, transparent, transparent 10px, rgba(0,0,0,.02) 10px, rgba(0,0,0,.02) 20px);
        }

        .dark .chat-messages.pattern-whatsapp {
          background: #0b141a;
          background-image: 
            repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(255,255,255,.02) 10px, rgba(255,255,255,.02) 20px),
            repeating-linear-gradient(-45deg, transparent, transparent 10px, rgba(0,0,0,.05) 10px, rgba(0,0,0,.05) 20px);
        }

        .chat-messages.pattern-geometric {
          background: #f0f0f0;
          background-image: 
            linear-gradient(30deg, #f5f5f5 12%, transparent 12.5%, transparent 87%, #f5f5f5 87.5%, #f5f5f5),
            linear-gradient(150deg, #f5f5f5 12%, transparent 12.5%, transparent 87%, #f5f5f5 87.5%, #f5f5f5);
          background-size: 20px 35px;
        }

        .dark .chat-messages.pattern-geometric {
          background: #1a1a1a;
          background-image: 
            linear-gradient(30deg, #222 12%, transparent 12.5%, transparent 87%, #222 87.5%, #222),
            linear-gradient(150deg, #222 12%, transparent 12.5%, transparent 87%, #222 87.5%, #222);
        }

        .chat-messages.pattern-dots {
          background: #f5f5f5;
          background-image: radial-gradient(circle, #ddd 1px, transparent 1px);
          background-size: 20px 20px;
        }

        .dark .chat-messages.pattern-dots {
          background: #1e1e1e;
          background-image: radial-gradient(circle, #333 1px, transparent 1px);
        }

        .message {
          display: flex;
          gap: 12px;
          animation: fadeIn 0.3s ease;
          align-items: flex-start;
        }

        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .user-message {
          justify-content: flex-end;
        }

        .bot-message {
          justify-content: flex-start;
        }

        .avatar {
          font-size: 32px;
          width: 45px;
          height: 45px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          border-radius: 50%;
          flex-shrink: 0;
          box-shadow: 0 4px 10px rgba(0,0,0,0.1);
        }

        .message-wrapper {
          display: flex;
          flex-direction: column;
          gap: 4px;
          max-width: 70%;
        }

        .message-content {
          padding: 12px 16px;
          border-radius: 12px;
          line-height: 1.6;
          word-wrap: break-word;
          box-shadow: 0 1px 2px rgba(0,0,0,0.1);
        }

        .user-message .message-content {
          background: #dcf8c6;
          color: #000;
          border-bottom-right-radius: 2px;
        }

        .dark .user-message .message-content {
          background: #005c4b;
          color: #fff;
        }

        .bot-message .message-content {
          background: white;
          color: #000;
          border-bottom-left-radius: 2px;
        }

        .dark .bot-message .message-content {
          background: #1f2c34;
          color: #e9edef;
        }

        .message-actions {
          display: flex;
          gap: 4px;
          margin-left: 8px;
        }

        .message-actions button {
          background: rgba(102, 126, 234, 0.1);
          border: none;
          padding: 6px 8px;
          border-radius: 6px;
          cursor: pointer;
          color: #667eea;
          transition: all 0.2s;
        }

        .dark .message-actions button {
          background: rgba(102, 126, 234, 0.2);
          color: #8b9ff7;
        }

        .message-actions button:hover {
          background: #667eea;
          color: white;
        }

        .uploaded-image {
          max-width: 100%;
          border-radius: 8px;
        }

        .typing-indicator {
          display: flex;
          gap: 5px;
          padding: 10px;
        }

        .typing-indicator span {
          width: 8px;
          height: 8px;
          background: #667eea;
          border-radius: 50%;
          animation: typing 1.4s infinite;
        }

        .typing-indicator span:nth-child(2) {
          animation-delay: 0.2s;
        }

        .typing-indicator span:nth-child(3) {
          animation-delay: 0.4s;
        }

        @keyframes typing {
          0%, 60%, 100% {
            transform: translateY(0);
          }
          30% {
            transform: translateY(-10px);
          }
        }

        .markdown-content {
          line-height: 1.8;
        }

        .markdown-content h2 {
          font-size: 1.2em;
          margin: 12px 0 8px;
          font-weight: 600;
          color: #667eea;
        }

        .dark .markdown-content h2 {
          color: #8b9ff7;
        }

        .markdown-content p {
          margin-bottom: 10px;
        }

        .markdown-content ul, .markdown-content ol {
          margin-left: 20px;
          margin-bottom: 10px;
        }

        .markdown-content code {
          background: rgba(102, 126, 234, 0.1);
          padding: 2px 6px;
          border-radius: 4px;
          font-family: 'Courier New', monospace;
          font-size: 0.9em;
        }

        .markdown-content strong {
          font-weight: 600;
          color: #667eea;
        }

        .dark .markdown-content strong {
          color: #8b9ff7;
        }

        .chat-input-wrapper {
          padding: 15px 20px;
          background: #f0f0f0;
          border-top: 1px solid #ddd;
          display: flex;
          gap: 8px;
          align-items: center;
          position: relative;
        }

        .dark .chat-input-wrapper {
          background: #1e1e1e;
          border-top-color: #333;
        }

        .upload-btn, .voice-btn {
          background: #667eea;
          border: none;
          padding: 12px;
          border-radius: 50%;
          color: white;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s;
        }

        .voice-btn.listening {
          background: #ff4444;
          animation: pulse 1s infinite;
        }

        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.1); }
        }

        .upload-btn:hover:not(:disabled), .voice-btn:hover:not(:disabled) {
          transform: scale(1.05);
        }

        .emoji-picker-wrapper {
          position: relative;
        }

        .emoji-btn {
          background: none;
          border: none;
          color: #667eea;
          cursor: pointer;
          padding: 8px;
        }

        .emoji-picker {
          position: absolute;
          bottom: 60px;
          left: 0;
          background: white;
          border-radius: 12px;
          padding: 12px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.2);
          z-index: 100;
          min-width: 280px;
        }

        .dark .emoji-picker {
          background: #2a2a2a;
          border: 1px solid #444;
        }

        .emoji-picker-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
          padding-bottom: 8px;
          border-bottom: 1px solid #eee;
          color: #333;
        }

        .dark .emoji-picker-header {
          border-bottom-color: #444;
          color: #fff;
        }

        .emoji-grid {
          display: grid;
          grid-template-columns: repeat(8, 1fr);
          gap: 4px;
        }

        .emoji-grid button {
          background: none;
          border: none;
          font-size: 24px;
          cursor: pointer;
          padding: 8px;
          border-radius: 6px;
          transition: all 0.2s;
        }

        .emoji-grid button:hover {
          background: #f0f0f0;
          transform: scale(1.2);
        }

        .dark .emoji-grid button:hover {
          background: #3a3a3a;
        }

        .chat-input {
          flex: 1;
          display: flex;
          gap: 10px;
        }

        .chat-input input {
          flex: 1;
          padding: 12px 18px;
          border: none;
          border-radius: 25px;
          font-size: 14px;
          outline: none;
          background: white;
          color: #333;
        }

        .dark .chat-input input {
          background: #2a2a2a;
          color: #fff;
        }

        .chat-input input::placeholder {
          color: #999;
        }

        .dark .chat-input input::placeholder {
          color: #666;
        }

        .chat-input input:focus {
          box-shadow: 0 0 0 2px #667eea;
        }

        .chat-input button {
          background: #667eea;
          border: none;
          padding: 12px 20px;
          border-radius: 25px;
          color: white;
          cursor: pointer;
        }

        .chat-input button:hover:not(:disabled) {
          transform: scale(1.05);
          background: #764ba2;
        }

        .chat-input button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0,0,0,0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
        }

        .modal-content {
          background: white;
          padding: 30px;
          border-radius: 16px;
          width: 90%;
          max-width: 450px;
          position: relative;
          max-height: 80vh;
          overflow-y: auto;
        }

        .dark .modal-content {
          background: #2a2a2a;
          color: #fff;
        }

        .modal-close {
          position: absolute;
          top: 15px;
          right: 15px;
          background: none;
          border: none;
          color: #666;
          cursor: pointer;
        }

        .dark .modal-close {
          color: #aaa;
        }

        .modal-content h2 {
          margin-bottom: 10px;
        }

        .modal-content > p {
          color: #666;
          margin-bottom: 20px;
          font-size: 14px;
        }

        .dark .modal-content > p {
          color: #aaa;
        }

        .error-message {
          background: #ffebee;
          color: #c62828;
          padding: 10px;
          border-radius: 8px;
          margin-bottom: 15px;
          font-size: 13px;
        }

        .google-login-btn {
          width: 100%;
          padding: 12px;
          background: white;
          border: 1px solid #ddd;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          cursor: pointer;
          font-size: 14px;
          transition: all 0.2s;
        }

        .dark .google-login-btn {
          background: #3a3a3a;
          border-color: #555;
          color: #fff;
        }

        .google-login-btn:hover:not(:disabled) {
          background: #f5f5f5;
          border-color: #667eea;
        }

        .google-login-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .divider {
          text-align: center;
          margin: 20px 0;
          color: #999;
          position: relative;
        }

        .divider::before, .divider::after {
          content: '';
          position: absolute;
          top: 50%;
          width: 40%;
          height: 1px;
          background: #ddd;
        }

        .divider::before { left: 0; }
        .divider::after { right: 0; }

        .modal-content form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .modal-content input {
          padding: 12px;
          border: 1px solid #ddd;
          border-radius: 8px;
          font-size: 14px;
          outline: none;
        }

        .dark .modal-content input {
          background: #3a3a3a;
          border-color: #555;
          color: #fff;
        }

        .modal-content input:focus {
          border-color: #667eea;
        }

        .email-login-btn {
          padding: 12px;
          background: #667eea;
          border: none;
          border-radius: 8px;
          color: white;
          font-size: 14px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }

        .email-login-btn:hover:not(:disabled) {
          background: #764ba2;
        }

        .email-login-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .toggle-signup, .guest-btn {
          width: 100%;
          padding: 10px;
          background: transparent;
          border: none;
          color: #667eea;
          font-size: 13px;
          cursor: pointer;
          margin-top: 10px;
        }

        .guest-btn {
          text-decoration: underline;
        }

        .settings-section {
          margin-bottom: 20px;
        }

        .settings-section h3 {
          font-size: 16px;
          margin-bottom: 12px;
          color: #667eea;
        }

        .pattern-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
        }

        .pattern-btn {
          background: #f5f5f5;
          border: 2px solid transparent;
          padding: 12px;
          border-radius: 12px;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }

        .dark .pattern-btn {
          background: #3a3a3a;
        }

        .pattern-btn:hover {
          border-color: #667eea;
        }

        .pattern-btn.active {
          border-color: #667eea;
          background: rgba(102, 126, 234, 0.1);
        }

        .pattern-preview {
          width: 100%;
          height: 60px;
          border-radius: 8px;
          border: 1px solid #ddd;
          }

        .chat-messages::-webkit-scrollbar,
        .sidebar-content::-webkit-scrollbar,
        .modal-content::-webkit-scrollbar {
          width: 6px;
        }

        .chat-messages::-webkit-scrollbar-thumb,
        .sidebar-content::-webkit-scrollbar-thumb,
        .modal-content::-webkit-scrollbar-thumb {
          background: rgba(0,0,0,0.2);
          border-radius: 10px;
        }

        /* Responsive Mobile & Tablet */
        @media (max-width: 1024px) {
          .sidebar {
            position: fixed;
            left: 0;
            top: 0;
            height: 100vh;
            z-index: 1000;
            box-shadow: 2px 0 20px rgba(0,0,0,0.3);
          }

          .sidebar.closed {
            margin-left: -300px;
          }

          /* Overlay saat sidebar terbuka */
          .app::before {
            content: '';
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0,0,0,0.5);
            z-index: 999;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.3s ease;
          }

          .app:has(.sidebar.open)::before {
            opacity: 1;
            pointer-events: auto;
          }

          .message-wrapper {
            max-width: 85%;
          }

          .chat-header h1 {
            font-size: 18px;
          }

          .bot-avatar-header {
            font-size: 28px;
          }

          .pattern-grid {
            grid-template-columns: 1fr;
          }

          /* Input lebih kecil */
          .chat-input-wrapper {
            padding: 10px 15px;
          }

          .upload-btn, .voice-btn {
            padding: 10px;
          }

          .chat-input input {
            font-size: 13px;
            padding: 10px 15px;
          }

          /* Sidebar tabs lebih compact */
          .sidebar-tabs button span {
            display: none;
          }

          .sidebar-tabs button {
            padding: 10px 5px;
          }

          /* Modal di mobile */
          .modal-content {
            width: 95%;
            padding: 20px;
          }

          /* Emoji picker di mobile */
          .emoji-grid {
            grid-template-columns: repeat(6, 1fr);
          }
        }

        @media (max-width: 480px) {
          .sidebar {
            width: 280px;
          }

          .sidebar.closed {
            margin-left: -280px;
          }

          .chat-header {
            padding: 10px 15px;
          }

          .chat-header h1 {
            font-size: 16px;
          }

          .chat-header p {
            font-size: 10px;
          }

          .bot-avatar-header {
            font-size: 24px;
          }

          .message-content {
            font-size: 14px;
            padding: 10px 14px;
          }

          .avatar {
            width: 40px;
            height: 40px;
            font-size: 28px;
          }

          .upload-btn, .voice-btn {
            padding: 8px;
          }

          .emoji-grid {
            grid-template-columns: repeat(5, 1fr);
          }

          .emoji-grid button {
            font-size: 20px;
            padding: 6px;
          }

          /* Button aksi message lebih besar */
          .message-actions button {
            padding: 8px 10px;
          }
        }

          .message-wrapper {
            max-width: 85%;
          }

          .pattern-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}