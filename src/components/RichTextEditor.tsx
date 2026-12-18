import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  ImagePlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

export function RichTextEditor({ value, onChange, placeholder }: RichTextEditorProps) {
  const { authFetch } = useAuth();
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value]);

  const emitChange = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const exec = (command: string, commandVal?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, commandVal);
    emitChange();
  };

  const handleInsertLink = () => {
    const url = window.prompt('লিংক (https://...) লিখুন:');
    if (url && /^https?:\/\//i.test(url.trim())) {
      exec('createLink', url.trim());
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('media_type', 'photo');
      const res = await authFetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (res.ok && data.url) {
        exec('insertImage', data.url);
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="border border-neutral-300 bg-white">
      <div className="flex flex-wrap items-center gap-1 p-2 border-b border-neutral-200 bg-neutral-50">
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h2>')}
          title="শিরোনাম ২"
          className="p-2 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold"
        >
          <Heading2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h3>')}
          title="শিরোনাম ৩"
          className="p-2 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold"
        >
          <Heading3 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('bold')}
          title="বোল্ড"
          className="p-2 hover:bg-neutral-200 text-neutral-800"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('italic')}
          title="ইটালিক"
          className="p-2 hover:bg-neutral-200 text-neutral-800"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('underline')}
          title="আন্ডারলাইন"
          className="p-2 hover:bg-neutral-200 text-neutral-800"
        >
          <Underline className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<blockquote>')}
          title="উদ্ধৃতি"
          className="p-2 hover:bg-neutral-200 text-neutral-800"
        >
          <Quote className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('insertUnorderedList')}
          title="বুলেট তালিকা"
          className="p-2 hover:bg-neutral-200 text-neutral-800"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('insertOrderedList')}
          title="সংখ্যা তালিকা"
          className="p-2 hover:bg-neutral-200 text-neutral-800"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleInsertLink}
          title="লিংক যোগ করুন"
          className="p-2 hover:bg-neutral-200 text-neutral-800"
        >
          <LinkIcon className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          title="লেখার ভেতরে ছবি যোগ করুন"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 hover:bg-neutral-200 text-neutral-800 text-xs font-medium"
        >
          <ImagePlus className="w-4 h-4 text-red-700" />
          {uploading ? 'আপলোড হচ্ছে...' : 'ছবি যোগ'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleImageUpload}
          className="hidden"
        />
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        data-placeholder={placeholder || 'এখানে বিস্তারিত সংবাদ লিখুন...'}
        className="min-h-[220px] sm:min-h-[280px] p-3 sm:p-4 text-base leading-relaxed text-neutral-900 focus:outline-none article-prose break-words overflow-x-hidden"
      />
    </div>
  );
}
