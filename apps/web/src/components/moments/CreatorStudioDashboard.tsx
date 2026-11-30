'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { PremiumIcon } from '@/components/premium-icons';

interface Video {
  id: number;
  title: string;
  description?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  status: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  createdAt: string;
}

interface Podcast {
  id: number;
  title: string;
  description?: string;
  coverImageUrl?: string;
  status: string;
  episodeCount: number;
  createdAt: string;
}

interface LiveStream {
  id: number;
  title: string;
  description?: string;
  status: string;
  viewerCount: number;
  startedAt?: string;
  endedAt?: string;
}

interface CreatorStudioDashboardProps {
  user: any;
}

export default function CreatorStudioDashboard({ user }: CreatorStudioDashboardProps) {
  const [activeTab, setActiveTab] = useState<'content' | 'analytics' | 'comments'>('content');
  const [videos, setVideos] = useState<Video[]>([]);
  const [podcasts, setPodcasts] = useState<Podcast[]>([]);
  const [liveStreams, setLiveStreams] = useState<LiveStream[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [videosData, podcastsData, liveData] = await Promise.all([
        apiFetch<Video[]>('/studio/videos'),
        apiFetch<Podcast[]>('/studio/podcasts'),
        apiFetch<LiveStream[]>('/studio/live'),
      ]);
      setVideos(videosData || []);
      setPodcasts(podcastsData || []);
      setLiveStreams(liveData || []);
    } catch (err) {
      console.error('Failed to load studio data:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div style={{ padding: '24px' }}>
        <div className="skeleton" style={{ height: '32px', width: '200px', marginBottom: '24px' }} />
        <div style={{ display: 'grid', gap: '16px' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="card" style={{ padding: '16px' }}>
              <div className="skeleton" style={{ height: '20px', width: '60%', marginBottom: '8px' }} />
              <div className="skeleton" style={{ height: '14px', width: '40%' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px' }}>
      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '8px' }}>Creator Studio</h1>
        <p style={{ color: 'var(--text-muted)', margin: 0 }}>
          Manage your content, track performance, and engage with your audience
        </p>
      </div>

      {/* Stats Overview */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div className="card" style={{ padding: '20px', textAlign: 'center' }}>
          <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--brand)', marginBottom: '4px' }}>
            {videos.length + podcasts.length + liveStreams.length}
          </div>
          <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Total Content</div>
        </div>
        <div className="card" style={{ padding: '20px', textAlign: 'center' }}>
          <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--brand)', marginBottom: '4px' }}>
            {videos.reduce((sum, v) => sum + v.viewCount, 0).toLocaleString()}
          </div>
          <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Total Views</div>
        </div>
        <div className="card" style={{ padding: '20px', textAlign: 'center' }}>
          <div style={{ fontSize: '32px', fontWeight: 700, color: 'var(--brand)', marginBottom: '4px' }}>
            {liveStreams.filter(s => s.status === 'LIVE').length}
          </div>
          <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Live Now</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs" style={{ marginBottom: '24px' }}>
        <button
          className={`tab ${activeTab === 'content' ? 'active' : ''}`}
          onClick={() => setActiveTab('content')}
        >
          My Content
        </button>
        <button
          className={`tab ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          Analytics
        </button>
        <button
          className={`tab ${activeTab === 'comments' ? 'active' : ''}`}
          onClick={() => setActiveTab('comments')}
        >
          Comments
        </button>
      </div>

      {/* Content Tab */}
      {activeTab === 'content' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Videos */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 600, margin: 0 }}>Videos</h2>
              <Link href="/moments?create=video" className="btn sm">
                <PremiumIcon name="plus" size={16} /> Upload Video
              </Link>
            </div>
            {videos.length === 0 ? (
              <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <PremiumIcon name="video" size={48} />
                <div style={{ marginTop: '16px' }}>No videos yet. Upload your first video!</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
                {videos.map((video) => (
                  <div key={video.id} className="card" style={{ overflow: 'hidden' }}>
                    <div style={{
                      aspectRatio: '16/9',
                      background: video.thumbnailUrl ? `url(${video.thumbnailUrl})` : 'var(--bg-secondary)',
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      position: 'relative',
                    }}>
                      <div style={{
                        position: 'absolute',
                        top: '8px',
                        right: '8px',
                        background: 'rgba(0,0,0,0.7)',
                        color: '#fff',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        fontSize: '12px',
                        fontWeight: 600,
                      }}>
                        {video.status}
                      </div>
                    </div>
                    <div style={{ padding: '16px' }}>
                      <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {video.title}
                      </h3>
                      <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: 'var(--text-muted)', marginBottom: '12px' }}>
                        <span>{video.viewCount.toLocaleString()} views</span>
                        <span>{video.likeCount} likes</span>
                        <span>{video.commentCount} comments</span>
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {formatDate(video.createdAt)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Podcasts */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 600, margin: 0 }}>Podcasts</h2>
              <Link href="/moments?create=podcast" className="btn sm">
                <PremiumIcon name="plus" size={16} /> Create Podcast
              </Link>
            </div>
            {podcasts.length === 0 ? (
              <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <PremiumIcon name="mic" size={48} />
                <div style={{ marginTop: '16px' }}>No podcasts yet. Start your podcast journey!</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
                {podcasts.map((podcast) => (
                  <div key={podcast.id} className="card" style={{ overflow: 'hidden' }}>
                    <div style={{
                      aspectRatio: '1',
                      background: podcast.coverImageUrl ? `url(${podcast.coverImageUrl})` : 'var(--brand-bg)',
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      {!podcast.coverImageUrl && <PremiumIcon name="mic" size={48} />}
                    </div>
                    <div style={{ padding: '16px' }}>
                      <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {podcast.title}
                      </h3>
                      <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                        {podcast.episodeCount} episodes
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {formatDate(podcast.createdAt)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Streams */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 600, margin: 0 }}>Live Streams</h2>
              <Link href="/moments?create=live" className="btn sm">
                <PremiumIcon name="video" size={16} /> Go Live
              </Link>
            </div>
            {liveStreams.length === 0 ? (
              <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <PremiumIcon name="video" size={48} />
                <div style={{ marginTop: '16px' }}>No live streams yet. Start broadcasting!</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
                {liveStreams.map((stream) => (
                  <div key={stream.id} className="card" style={{ overflow: 'hidden' }}>
                    <div style={{
                      aspectRatio: '16/9',
                      background: 'var(--bg-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                    }}>
                      <PremiumIcon name="video" size={48} />
                      {stream.status === 'LIVE' && (
                        <div style={{
                          position: 'absolute',
                          top: '8px',
                          left: '8px',
                          background: 'var(--danger)',
                          color: '#fff',
                          padding: '4px 8px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: 700,
                        }}>
                          LIVE
                        </div>
                      )}
                    </div>
                    <div style={{ padding: '16px' }}>
                      <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {stream.title}
                      </h3>
                      <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                        {stream.viewerCount.toLocaleString()} viewers
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {stream.startedAt ? formatDate(stream.startedAt) : 'Scheduled'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Analytics Tab */}
      {activeTab === 'analytics' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="card" style={{ padding: '24px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '16px' }}>Performance Overview</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--brand)' }}>
                  {videos.reduce((sum, v) => sum + v.viewCount, 0).toLocaleString()}
                </div>
                <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Total Views</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--brand)' }}>
                  {videos.reduce((sum, v) => sum + v.likeCount, 0).toLocaleString()}
                </div>
                <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Total Likes</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--brand)' }}>
                  {videos.reduce((sum, v) => sum + v.commentCount, 0).toLocaleString()}
                </div>
                <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Total Comments</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--brand)' }}>
                  {podcasts.reduce((sum, p) => sum + p.episodeCount, 0)}
                </div>
                <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Episodes</div>
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: '24px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '16px' }}>Top Performing Content</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[...videos]
                .sort((a, b) => b.viewCount - a.viewCount)
                .slice(0, 5)
                .map((video) => (
                  <div key={video.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                    <div style={{
                      width: '80px',
                      height: '45px',
                      background: video.thumbnailUrl ? `url(${video.thumbnailUrl})` : 'var(--bg-tertiary)',
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      borderRadius: '6px',
                      flexShrink: 0,
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {video.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {video.viewCount.toLocaleString()} views · {video.likeCount} likes
                      </div>
                    </div>
                  </div>
                ))}
              {videos.length === 0 && (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  No content to analyze yet
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Comments Tab */}
      {activeTab === 'comments' && (
        <div className="card" style={{ padding: '24px' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '16px' }}>Recent Comments</h2>
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
            <PremiumIcon name="message-circle" size={48} />
            <div style={{ marginTop: '16px' }}>Comment management coming soon</div>
          </div>
        </div>
      )}
    </div>
  );
}
