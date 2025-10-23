import { useState } from 'react';
import { Search, X } from 'lucide-react';

export default function SearchChat({ conversations, onSelectConversation }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  const handleSearch = (query) => {
    setSearchQuery(query);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    const results = conversations.filter(conv => 
      conv.title.toLowerCase().includes(query.toLowerCase()) ||
      conv.messages.some(msg => msg.text.toLowerCase().includes(query.toLowerCase()))
    );
    setSearchResults(results);
  };

  return (
    <div className="search-container">
      <div className="search-input-wrapper">
        <Search size={18} />
        <input
          type="text"
          placeholder="Cari percakapan..."
          value={searchQuery}
          onChange={(e) => handleSearch(e.target.value)}
        />
        {searchQuery && (
          <button onClick={() => { setSearchQuery(''); setSearchResults([]); }}>
            <X size={18} />
          </button>
        )}
      </div>

      {searchResults.length > 0 && (
        <div className="search-results">
          {searchResults.map(conv => (
            <div
              key={conv.id}
              className="search-result-item"
              onClick={() => {
                onSelectConversation(conv.id);
                setSearchQuery('');
                setSearchResults([]);
              }}
            >
              <p className="result-title">{conv.title}</p>
              <p className="result-preview">
                {conv.messages[conv.messages.length - 1]?.text.substring(0, 60)}...
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}