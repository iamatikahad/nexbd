'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { PremiumIcon } from '@/components/premium-icons';

interface TrendingTopic {
  tag: string;
  count: number;
  category?: string;
}

interface SuggestedPerson {
  id: number;
  username: string;
  displayName: string;
  avatarUrl?: string;
  isVerified?: boolean;
  followerCount?: number;
}

export default function TrendingTopics() {
  const [topics, setTopics] = useState<TrendingTopic[]>([]);
  const [suggestedPeople, setSuggestedPeople] = useState<SuggestedPerson[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [trendingData, peopleData] = await Promise.all([
        apiFetch<TrendingTopic[]>('/social/trending'),
        apiFetch<SuggestedPerson[]>('/social/suggested-people'),
      ]);
      setTopics(trendingData || []);
      setSuggestedPeople(peopleData || []);
    } catch (err) {
      console.error('Failed to load trending data:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '16px' }}>
        <div className="skeleton" style={{ height: '20px', width: '120px', marginBottom: '16px' }} />
        {[1, 2, 3].map((i) => (
          <div key={i} style={{ marginBottom: '12px' }}>
            <div className="skeleton" style={{ height: '16px', width: '100%', marginBottom: '4px' }} />
            <div className="skeleton" style={{ height: '12px', width: '60%' }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={{ padding: '16px' }}>
      {/* Trending Now */}
      <div style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <PremiumIcon name="trending-up" size={20} />
          <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Trending Now</h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {topics.slice(0, 5).map((topic, index) => (
            <Link
              key={topic.tag}
              href={`/moments?tab=trending&tag=${topic.tag}`}
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div style={{
                padding: '12px',
                borderRadius: '8px',
                background: 'var(--bg-secondary)',
                transition: 'background 0.2s ease',
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-tertiary)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>
                    #{index + 1}
                  </span>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--brand)' }}>
                    {topic.tag}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {topic.count.toLocaleString()} posts
                </div>
              </div>
            </Link>
          ))}
          {topics.length === 0 && (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
              No trending topics yet
            </div>
          )}
        </div>
      </div>

      {/* Suggested People */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <PremiumIcon name="users" size={20} />
          <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Suggested People</h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {suggestedPeople.slice(0, 5).map((person) => (
            <div
              key={person.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '12px',
                borderRadius: '8px',
                background: 'var(--bg-secondary)',
                transition: 'background 0.2s ease',
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-tertiary)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
            >
              <Link href={`/u/${person.username}`}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '50%',
                    background: person.avatarUrl ? `url(${person.avatarUrl})` : 'var(--brand)',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    flexShrink: 0,
                  }}
                />
              </Link>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Link
                    href={`/u/${person.username}`}
                    style={{ textDecoration: 'none', color: 'inherit' }}
                  >
                    <span style={{ fontSize: '14px', fontWeight: 600 }}>
                      {person.displayName || person.username}
                    </span>
                  </Link>
                  {person.isVerified && (
                    <PremiumIcon name="check-circle" size={14} />
                  )}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  @{person.username}
                </div>
              </div>
              <button
                className="btn sm"
                onClick={async () => {
                  try {
                    await apiFetch(`/social/users/${person.id}/follow`, { method: 'POST' });
                    loadData(); // Refresh to update suggestions
                  } catch (err) {
                    console.error('Failed to follow:', err);
                  }
                }}
                style={{ flexShrink: 0 }}
              >
                Follow
              </button>
            </div>
          ))}
          {suggestedPeople.length === 0 && (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
              No suggestions available
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
