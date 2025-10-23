import { useState } from 'react';
import { Send, Mic } from 'lucide-react';

export default function ChatInput({ onSend, isLoading }) {
  const [input, setInput] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSend(input);
      setInput('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="chat-input">
      <input
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Tanya apa saja ke Dharma AI..."
        disabled={isLoading}
      />
      <button type="submit" disabled={isLoading || !input.trim()}>
        <Send size={20} />
      </button>
    </form>
  )
}