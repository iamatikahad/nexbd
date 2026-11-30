'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PremiumIcon } from '@/components/premium-icons';

interface PostComposerProps {
  user: any;
  onPostCreated: () => void;
}

export default function PostComposer({ user, onPostCreated }: PostComposerProps) {
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showFeelingPicker, setShowFeelingPicker] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setMediaFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setMediaPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !mediaFile) return;

    setPosting(true);
    try {
      const formData = new FormData();
      formData.append('content', content);
      formData.append('visibility', visibility);
      if (mediaFile) {
        formData.append('media', mediaFile);
      }

      await apiFetch('/social/posts', { method: 'POST', body: formData });
      setContent('');
      setMediaFile(null);
      setMediaPreview(null);
      onPostCreated();
    } catch (err: any) {
      alert(err.message || 'Failed to create post');
    } finally {
      setPosting(false);
    }
  };

  const insertEmoji = (emoji: string) => {
    setContent((prev) => prev + emoji);
    setShowEmojiPicker(false);
  };

  const commonEmojis = ['😀', '😂', '😍', '🤔', '👍', '❤️', '🎉', '🔥', '✨', '💯'];

  const feelings = [
    { emoji: '😊', label: 'Happy' },
    { emoji: '😢', label: 'Sad' },
    { emoji: '😡', label: 'Angry' },
    { emoji: '😴', label: 'Tired' },
    { emoji: '🤒', label: 'Sick' },
    { emoji: '🥳', label: 'Excited' },
  ];

  return (
    <div className="card" style={{ marginBottom: '24px', padding: '20px' }}>
      <form onSubmit={handleSubmit}>
        <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: user?.avatarUrl ? `url(${user.avatarUrl})` : 'var(--brand)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1 }}>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What's on your mind?"
              rows={3}
              style={{
                width: '100%',
                border: 'none',
                resize: 'none',
                fontSize: '16px',
                fontFamily: 'inherit',
                outline: 'none',
                background: 'transparent',
              }}
            />
          </div>
        </div>

        {/* Media Preview */}
        {mediaPreview && (
          <div style={{ marginBottom: '16px', position: 'relative' }}>
            <img
              src={mediaPreview}
              alt="Preview"
              style={{
                width: '100%',
                maxHeight: '300px',
                objectFit: 'cover',
                borderRadius: '12px',
              }}
            />
            <button
              type="button"
              onClick={() => {
                setMediaFile(null);
                setMediaPreview(null);
              }}
              style={{
                position: 'absolute',
                top: '8px',
                right: '8px',
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                background: 'rgba(0,0,0,0.6)',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', gap: '8px', position: 'relative' }}>
            {/* Photo Upload */}
            <label className="btn sm ghost" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <PremiumIcon name="image" size={18} />
              Photo
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
            </label>

            {/* Emoji Picker */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <PremiumIcon name="smile" size={18} />
                Emoji
              </button>
              {showEmojiPicker && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: '100%',
                    left: 0,
                    marginBottom: '8px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    padding: '12px',
                    boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                    zIndex: 100,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(5, 1fr)',
                    gap: '4px',
                  }}
                >
                  {commonEmojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertEmoji(emoji)}
                      style={{
                        width: '36px',
                        height: '36px',
                        border: 'none',
                        background: 'transparent',
                        fontSize: '20px',
                        cursor: 'pointer',
                        borderRadius: '8px',
                        transition: 'background 0.2s ease',
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Feeling Picker */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => setShowFeelingPicker(!showFeelingPicker)}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <PremiumIcon name="heart" size={18} />
                Feeling
              </button>
              {showFeelingPicker && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: '100%',
                    left: 0,
                    marginBottom: '8px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    padding: '12px',
                    boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                    zIndex: 100,
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    {feelings.map((feeling) => (
                      <button
                        key={feeling.label}
                        type="button"
                        onClick={() => {
                          setContent((prev) => `${prev} is feeling ${feeling.label.toLowerCase()} ${feeling.emoji}`);
                          setShowFeelingPicker(false);
                        }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '8px',
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          borderRadius: '8px',
                          transition: 'background 0.2s ease',
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                      >
                        <span style={{ fontSize: '24px' }}>{feeling.emoji}</span>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{feeling.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Check In */}
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => setContent((prev) => `${prev} is at `)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <PremiumIcon name="location" size={18} />
              Check In
            </button>
          </div>

          {/* Submit Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value)}
              className="input"
              style={{ width: 'auto', padding: '6px 12px', fontSize: '14px' }}
            >
              <option value="PUBLIC">Public</option>
              <option value="FRIENDS">Friends</option>
              <option value="PRIVATE">Only me</option>
            </select>
            <button
              type="submit"
              className="btn"
              disabled={posting || (!content.trim() && !mediaFile)}
              style={{ minWidth: '100px' }}
            >
              {posting ? 'Posting...' : 'Post'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
