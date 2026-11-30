# NexBD — Unified Moments Architecture

## Overview

The unified Moments platform consolidates social content creation and management into a single interface, integrating the former Studio module as **Creator Studio**.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        NexBD App                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              Moments (/moments)                       │  │
│  │                                                       │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │  │
│  │  │    Feed     │  │    Saved    │  │  Trending   │  │  │
│  │  │             │  │             │  │             │  │  │
│  │  │ • Posts     │  │ • Bookmarks │  │ • Hashtags  │  │  │
│  │  │ • Stories   │  │             │  │             │  │  │
│  │  │ • Likes     │  │             │  │             │  │  │
│  │  │ • Comments  │  │             │  │             │  │  │
│  │  │ • Follows   │  │             │  │             │  │  │
│  │  └─────────────┘  └─────────────┘  └─────────────┘  │  │
│  │                                                       │  │
│  │  ┌─────────────────────────────────────────────────┐  │  │
│  │  │           Creator Studio                        │  │  │
│  │  │                                                 │  │  │
│  │  │  ┌──────────┐  ┌──────────┐  ┌──────────┐     │  │  │
│  │  │  │ Videos   │  │ Podcasts │  │   Live   │     │  │  │
│  │  │  │          │  │          │  │ Streams  │     │  │  │
│  │  │  │ • Upload │  │ • Create │  │ • Schedule│     │  │  │
│  │  │  │ • Manage │  │ • Episodes│  │ • End    │     │  │  │
│  │  │  └──────────┘  └──────────┘  └──────────┘     │  │  │
│  │  └─────────────────────────────────────────────────┘  │  │
│  │                                                       │  │
│  │  ┌─────────────────────────────────────────────────┐  │  │
│  │  │              Create Menu (+)                     │  │  │
│  │  │                                                 │  │  │
│  │  │  • Create Post    • Create Story                │  │  │
│  │  │  • Upload Video   • Go Live                     │  │  │
│  │  │  • Publish Podcast                               │  │  │
│  │  └─────────────────────────────────────────────────┘  │  │
│  │                                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              Backend (NestJS)                         │  │
│  │                                                       │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │  │
│  │  │  Social     │  │Entertainment│  │   Media     │  │  │
│  │  │  Module     │  │   Module    │  │   Module    │  │  │
│  │  │             │  │             │  │             │  │  │
│  │  │ • Posts     │  │ • Videos    │  │ • Upload    │  │  │
│  │  │ • Stories   │  │ • Podcasts  │  │ • Storage   │  │  │
│  │  │ • Comments  │  │ • Live      │  │ • CDN       │  │  │
│  │  │ • Follows   │  │             │  │             │  │  │
│  │  └─────────────┘  └─────────────┘  └─────────────┘  │  │
│  │                                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │           Oracle Database                             │  │
│  │                                                       │  │
│  │  Social Tables          Entertainment Tables          │  │
│  │  ┌─────────────┐       ┌─────────────┐               │  │
│  │  │   posts     │       │   videos    │               │  │
│  │  │   stories   │       │  podcasts   │               │  │
│  │  │  comments   │       │ podcast_eps │               │  │
│  │  │   likes     │       │ live_streams│               │  │
│  │  │   follows   │       │             │               │  │
│  │  │   hashtags  │       │             │               │  │
│  │  └─────────────┘       └─────────────┘               │  │
│  │                                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Data Flow

### Post Creation
```
User → Create Menu → Post Composer → POST /posts → SocialService → Oracle → Response
```

### Story Creation
```
User → Create Menu → Story Composer → POST /stories → SocialService → Oracle → Response
```

### Video Upload
```
User → Create Menu → Video Form → Media Upload → POST /videos → EntertainmentService → Oracle → Response
```

### Podcast Creation
```
User → Create Menu → Podcast Form → POST /podcasts → EntertainmentService → Oracle → Response
```

### Live Stream Scheduling
```
User → Create Menu → Live Form → POST /live → EntertainmentService → Oracle → Response
```

## Component Structure

### Frontend Components

**MomentsPage** (`apps/web/src/app/(app)/moments/page.tsx`)
- Main container for unified platform
- Manages tabs: Feed, Saved, Trending, Creator Studio
- Create menu with 5 content types
- Lazy loads studio content on tab activation

**Create Menu**
- Dropdown menu with 5 options
- Opens appropriate composer modal
- Closes on selection or outside click

**Composer Modals**
- Post Composer: text, media, visibility
- Story Composer: caption, media, expiry
- Video Form: title, description, media upload
- Live Form: title, description, scheduling
- Podcast Form: title, description, episodes

**Creator Studio Tab**
- Videos section: list user's videos
- Podcasts section: list user's podcasts
- Live Streams section: list user's streams
- Management actions (edit, delete where supported)

### Backend Modules

**Social Module** (`apps/backend/src/modules/social/`)
- Posts, stories, comments, likes, follows
- Hashtags, trending, activity feed
- No changes required

**Entertainment Module** (`apps/backend/src/modules/entertainment/`)
- Videos, podcasts, live streams
- No changes required

**Media Module** (`apps/backend/src/modules/media/`)
- File upload, storage, CDN
- Shared across all content types
- No changes required

## State Management

### Frontend State

```typescript
// Tab state
tab: 'feed' | 'saved' | 'trending' | 'studio'

// Content state
posts: Post[]
stories: Story[]
tags: Tag[]
videos: Video[]
podcasts: Podcast[]
liveStreams: LiveStream[]

// UI state
showCreateMenu: boolean
createMode: 'post' | 'story' | 'video' | 'live' | 'podcast' | null
loading: boolean
error: unknown
busy: number | string | null

// Composer state
text: string
visibility: string
postMediaIds: number[]
storyCaption: string
storyHours: number
storyMediaId: number | null
videoTitle: string
videoDesc: string
videoVisibility: string
videoMediaId: number | null
podcastTitle: string
podcastDesc: string
liveTitle: string
liveDesc: string
```

### Backend State

**Oracle Database**
- All content stored in relational tables
- No in-memory state
- Transactions for data integrity
- Cursor-based pagination for feeds

## API Design

### Unified API Surface

**Social APIs** (existing)
```
GET    /posts/feed          - Feed with cursor pagination
POST   /posts               - Create post
GET    /posts/:id           - Get post
DELETE /posts/:id           - Delete post
POST   /posts/:id/like      - Toggle like
POST   /posts/:id/save      - Toggle save
POST   /posts/:id/share     - Share post
GET    /posts/:id/comments  - List comments
POST   /posts/:id/comments  - Add comment
GET    /posts/saved         - Saved posts
GET    /stories             - Active stories
POST   /stories             - Create story
POST   /stories/:id/view    - View story
POST   /stories/:id/react   - React to story
GET    /hashtags/trending   - Trending hashtags
GET    /hashtags/:tag/posts - Posts by hashtag
GET    /me/following        - Following list
GET    /me/followers        - Followers list
GET    /me/activity         - Activity feed
GET    /me/mentions         - Mentions feed
```

**Entertainment APIs** (existing)
```
GET    /videos/feed         - Video feed
GET    /videos/me           - My videos
POST   /videos              - Register video
DELETE /videos/:id          - Delete video
POST   /videos/:id/ready    - Mark video ready (admin)
GET    /podcasts            - List podcasts
GET    /podcasts/:id        - Get podcast
POST   /podcasts            - Create podcast
POST   /podcasts/:id/episodes - Add episode
GET    /live                - Live streams
POST   /live                - Schedule live stream
GET    /live/me             - My live streams
POST   /live/:id/end        - End live stream
```

**Media APIs** (existing)
```
POST   /media/upload        - Upload file
GET    /media/:id           - Get media
```

## Routing

### Frontend Routes

| Route | Component | Description |
|-------|-----------|-------------|
| `/moments` | MomentsPage | Unified social platform |
| `/moments?tab=studio` | MomentsPage | Creator Studio tab |
| `/studio` | StudioRedirect | Redirects to `/moments?tab=studio` |

### Navigation

**Connect Section:**
- Chats → `/chat`
- Calls → `/calls`
- People → `/friends`
- Moments → `/moments`
- Community → `/community`
- Notifications → `/notifications`
- Videos → `/video`

**Removed:**
- Studio → `/studio` (now redirects to Moments)

## Performance Optimization

### Lazy Loading
- Studio content loads only when Creator Studio tab activated
- Videos, podcasts, live streams fetched on-demand
- Reduces initial page load time

### Pagination
- Posts feed: cursor-based pagination (30 posts per page)
- Comments: limit 50 per post
- Stories: limit 100 active stories
- Videos: limit 20 per page
- Podcasts: limit 20 per page
- Live streams: limit 20 per page

### Caching
- No client-side caching (relies on Oracle query optimization)
- Browser caching for static assets
- CDN for media files

### Bundle Size
- Moments page: +2.1 kB
- No new dependencies
- Reuses existing components

## Security

### Authentication
- JWT-based authentication (existing)
- All API endpoints require valid token
- User ID extracted from JWT

### Authorization
- Post ownership enforced (author_id check)
- Video ownership enforced (creator_id check)
- Podcast ownership enforced (host_id check)
- Live stream ownership enforced (host_id check)
- Admin roles for moderation

### Data Validation
- File type validation (images, videos, audio)
- File size limits
- SQL injection prevention (parameterized queries)
- XSS prevention (input sanitization)

### Privacy
- Post visibility: PUBLIC, FRIENDS, PRIVATE
- Story visibility: EVERYONE, FRIENDS
- Video visibility: PUBLIC, UNLISTED
- Podcast visibility: PUBLIC, PRIVATE
- Live stream visibility: PUBLIC, PRIVATE

## Scalability

### Database
- Oracle Database with connection pooling
- Indexed queries for performance
- Cursor-based pagination for large datasets
- Partitioning ready (future)

### API
- NestJS with dependency injection
- Stateless architecture
- Horizontal scaling ready
- Load balancing compatible

### Frontend
- Next.js with code splitting
- Lazy loading for heavy components
- Optimized bundle size
- CDN for static assets

## Monitoring

### Metrics
- API response times
- Database query performance
- Error rates
- User engagement (likes, comments, shares)
- Content creation rates

### Logging
- NestJS structured logging
- Error tracking
- Audit logs for content moderation
- Performance monitoring

## Future Enhancements

### Phase 2
- Real-time live streaming (WebRTC/RTMP)
- Video transcoding pipeline (FFmpeg)
- Podcast audio player UI
- Advanced analytics dashboard
- Content scheduling
- Draft management
- Collaborative editing

### Phase 3
- AI-powered content recommendations
- Automated content moderation
- Monetization features
- Creator subscriptions
- Advanced privacy controls
- Multi-language support
