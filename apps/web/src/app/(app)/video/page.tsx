'use client';

export default function VideoPage() {
  return (
    <div>
      <div className="topbar"><h2 style={{ margin: 0 }}>Videos &amp; Live</h2></div>
      <div className="card" style={{ maxWidth: 640 }}>
        <span className="badge warn">NOT AVAILABLE YET</span>
        <h3 style={{ marginTop: 12 }}>Short video feed, live streaming & calls</h3>
        <p className="muted">
          These features require infrastructure that is not yet built or provisioned:
        </p>
        <ul className="muted" style={{ lineHeight: 1.9 }}>
          <li><strong>Video upload/feed</strong> — needs media transcoding pipeline (FFmpeg) and CDN/object storage; local disk storage exists for images/docs only.</li>
          <li><strong>Live streaming</strong> — needs a streaming provider (e.g. authorized RTMP/HLS service) and moderation tooling.</li>
          <li><strong>Voice/video calls</strong> — call sessions, history and WebRTC signaling are implemented (chat → call buttons, Calls tab), but real audio/video media requires TURN/STUN infrastructure that is not yet provisioned, so calls cannot carry media yet.</li>
        </ul>
        <p className="muted">
          These are tracked in <code>docs/FEATURE_TRACKING.md</code> as BLOCKED / NOT_STARTED.
          They will be enabled only when the required infrastructure and provider agreements are in place —
          no fake functionality is shown here.
        </p>
      </div>
    </div>
  );
}
