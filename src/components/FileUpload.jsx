import { useState } from 'react';
import { Upload, File, X } from 'lucide-react';
import * as mammoth from 'mammoth';

export default function FileUpload({ onFileProcessed, isLoading }) {
  const [uploadedFiles, setUploadedFiles] = useState([]);

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const fileInfo = {
      name: file.name,
      size: (file.size / 1024).toFixed(2) + ' KB',
      type: file.type
    };

    try {
      let content = '';

      // Handle different file types
      if (file.type === 'text/plain') {
        content = await file.text();
      } else if (file.type === 'application/pdf') {
        // PDF handling (simplified)
        content = `File PDF: ${file.name} (${fileInfo.size}) - Konten akan diproses...`;
      } else if (file.type.includes('word') || file.name.endsWith('.docx')) {
        // DOCX handling
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        content = result.value;
      } else if (file.type.startsWith('image/')) {
        // Image handling
        const reader = new FileReader();
        reader.onload = (e) => {
          content = e.target.result;
          onFileProcessed({ ...fileInfo, content, isImage: true });
        };
        reader.readAsDataURL(file);
        return;
      }

      setUploadedFiles(prev => [...prev, fileInfo]);
      onFileProcessed({ ...fileInfo, content });
    } catch (error) {
      console.error('Error processing file:', error);
      alert('Gagal memproses file: ' + error.message);
    }
  };

  return (
    <div className="file-upload-container">
      <label className="upload-btn" htmlFor="file-input">
        <Upload size={18} />
        <span>Upload File</span>
      </label>
      <input
        id="file-input"
        type="file"
        accept=".txt,.pdf,.doc,.docx,image/*"
        onChange={handleFileUpload}
        disabled={isLoading}
        style={{ display: 'none' }}
      />
      
      {uploadedFiles.length > 0 && (
        <div className="uploaded-files-list">
          {uploadedFiles.map((file, idx) => (
            <div key={idx} className="file-item">
              <File size={16} />
              <span>{file.name}</span>
              <button onClick={() => setUploadedFiles(prev => prev.filter((_, i) => i !== idx))}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}