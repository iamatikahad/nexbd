'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { PremiumIcon } from '@/components/premium-icons';

interface Story {
  id: number;
  userId: number;
  mediaUrl?: string;
  caption?: string;
  createdAt: string;
  expiresAt: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
}

interface StoriesCarouselProps {
  stories: Story[];
  onCreateStory?: () => void;
}

export default function StoriesCarousel({ stories, onCreateStory }: StoriesCarouselProps) {
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [progress, setProgress] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeStory) return;

    const duration = 5000; // 5 seconds per story
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          // Move to next story
          const currentIndex = stories.findIndex((s) => s.id === activeStory.id);
          const nextIndex = (currentIndex + 1) % stories.length;
          setActiveStory(stories[nextIndex]);
          return 0;
        }
        return prev + (100 / (duration / 100));
      });
    }, 100);

    return () => clearInterval(interval);
  }, [activeStory, stories]);

  const handleStoryClick = (story: Story) => {
    setActiveStory(story);
    setProgress(0);
  };

  const handleClose = () => {
    setActiveStory(null);
    setProgress(0);
  };

  const scrollLeft = () => {
    scrollRef.current?.scrollBy({ left: -200, behavior: 'smooth' });
  };

  const scrollRight = () => {
    scrollRef.current?.scrollBy({ left: 200, behavior: 'smooth' });
  };

  return (
    <div className="stories-carousel" style={{ marginBottom: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Stories</h3>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={scrollLeft}
            className="btn sm ghost"
            style={{ padding: '4px 8px' }}
            aria-label="Scroll left"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <button
            onClick={scrollRight}
            className="btn sm ghost"
            style={{ padding: '4px 8px' }}
            aria-label="Scroll right"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        style={{
          display: 'flex',
          gap: '16px',
          overflowX: 'auto',
          paddingBottom: '8px',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}
      >
        {/* Create Story Card */}
        <div
          onClick={onCreateStory}
          style={{
            flexShrink: 0,
            width: '80px',
            height: '120px',
            borderRadius: '12px',
            background: 'var(--brand-bg)',
            border: '2px dashed var(--brand)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
        >
          <PremiumIcon name="plus" size={24} />
          <span style={{ fontSize: '12px', marginTop: '4px', color: 'var(--brand)' }}>Create</span>
        </div>

        {/* Story Cards */}
        {stories.map((story) => (
          <div
            key={story.id}
            onClick={() => handleStoryClick(story)}
            style={{
              flexShrink: 0,
              width: '80px',
              height: '120px',
              borderRadius: '12px',
              background: story.mediaUrl ? `url(${story.mediaUrl})` : 'var(--bg-secondary)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              position: 'relative',
              cursor: 'pointer',
              overflow: 'hidden',
              transition: 'all 0.2s ease',
            }}
          >
            {/* Progress bar */}
            {activeStory?.id === story.id && (
              <div style={{
                position: 'absolute',
                top: '8px',
                left: '8px',
                right: '8px',
                height: '3px',
                background: 'rgba(255,255,255,0.3)',
                borderRadius: '2px',
                overflow: 'hidden',
              }}>
                <div style={{
                  width: `${progress}%`,
                  height: '100%',
                  background: '#fff',
                  transition: 'width 0.1s linear',
                }} />
              </div>
            )}

            {/* User info */}
            <div style={{
              position: 'absolute',
              bottom: '8px',
              left: '8px',
              right: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              <div style={{
                width: '24px',
                height: '24px',
                borderRadius: '50%',
                background: story.avatarUrl ? `url(${story.avatarUrl})` : 'var(--brand)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                border: '2px solid #fff',
              }} />
              <span style={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#fff',
                textShadow: '0 1px 2px rgba(0,0,0,0.5)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}>
                {story.displayName || story.username || 'User'}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Story Viewer Modal */}
      {activeStory && (
        <div
          onClick={handleClose}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            cursor: 'pointer',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '400px',
              maxHeight: '80vh',
              borderRadius: '16px',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            {activeStory.mediaUrl ? (
              <img
                src={activeStory.mediaUrl}
                alt={activeStory.caption || 'Story'}
                style={{
                  width: '100%',
                  height: 'auto',
                  display: 'block',
                }}
              />
            ) : (
              <div style={{
                width: '100%',
                height: '400px',
                background: 'var(--bg-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
              }}>
                {activeStory.caption || 'No media'}
              </div>
            )}

            {/* Close button */}
            <button
              onClick={handleClose}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'rgba(0,0,0,0.5)',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>

            {/* Caption */}
            {activeStory.caption && (
              <div style={{
                position: 'absolute',
                bottom: '0',
                left: '0',
                right: '0',
                padding: '16px',
                background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)',
                color: '#fff',
              }}>
                <div style={{ fontWeight: 600, marginBottom: '4px' }}>
                  {activeStory.displayName || activeStory.username || 'User'}
                </div>
                <div style={{ fontSize: '14px' }}>{activeStory.caption}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
