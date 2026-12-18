import React from "react";

export const SportBikeLogo: React.FC<{ width?: number; color?: string }> = ({
  width = 36,
  color = "#ff7e1b"
}) => (
  <svg
    width={width}
    height={Math.round(width * 0.56)}
    viewBox="0 0 96 54"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M18 40a11 11 0 1 1 11-11m38 11a11 11 0 1 1 11-11"
      stroke={color}
      strokeWidth="5"
      strokeLinecap="round"
    />
    <path
      d="M22 25h22l12-13h14l7 9-14 6-11 11H36l-9-8"
      stroke={color}
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M46 14l16-8c5 2 10 6 12 11l-18 4-10-7z" fill={color} />
    <path d="M4 22h14M8 29h11" stroke={color} strokeWidth="3" strokeLinecap="round" opacity="0.85" />
  </svg>
);

export const WifiBroadcastIcon: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.3" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.288 15.038a5.25 5.25 0 017.424 0M5.106 11.856c3.807-3.808 9.98-3.808 13.788 0M1.924 8.674c5.565-5.565 14.587-5.565 20.152 0M12.53 18.22l-.53.53-.53-.53a.75.75 0 011.06 0z" />
  </svg>
);

export const SearchIcon: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.3" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
  </svg>
);

export const JoinMeshIcon: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    <polyline points="10 17 15 12 10 7" />
    <line x1="15" y1="12" x2="3" y2="12" />
  </svg>
);

export const CopyIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const QrGridIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3h-3zM20 14v7M14 20h3" />
  </svg>
);

export const UserIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

export const BackArrowIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <polyline points="15 18 9 12 15 6" />
  </svg>
);

export const MicLiveIcon: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={size <= 22 ? 2.1 : 2.4} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
  </svg>
);

export const MicMutedIcon: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 9.75L19.5 12m0 0l2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6l4.72-4.72a.75.75 0 011.28.531V19.94a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.506-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.395C2.806 8.757 3.63 8.25 4.51 8.25H6.75z" />
  </svg>
);

export const HelmetNavIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M4 13a8 8 0 0 1 16 0v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3z" />
    <path d="M12 9h8l-1 4h-7V9z" />
  </svg>
);

export const SquadIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />
  </svg>
);

export const ChatIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
  </svg>
);

export const AlertsIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
  </svg>
);

export const SettingsIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
  </svg>
);

export const ChevronIcon: React.FC = () => (
  <svg className="setup-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
  </svg>
);

export const WarnTriangleIcon: React.FC<{ size?: number; color?: string }> = ({ size = 84, color = "currentColor" }) => (
  <svg className={size > 40 ? "pulse" : undefined} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
  </svg>
);

export const PhoneRingIcon: React.FC = () => (
  <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
  </svg>
);

export const PullOverCardIcon: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" aria-hidden="true">
    <polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" />
  </svg>
);

export const FuelLowCardIcon: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 22V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
    <path d="M3 22h12" />
    <path d="M15 11h2a2 2 0 0 1 2 2v4a2 2 0 0 0 4 0V9l-3-3" />
    <rect x="6" y="7" width="6" height="5" />
  </svg>
);

export const WaitUpCardIcon: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

export const SlowDownCardIcon: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 14l4-4" />
    <path d="M3.34 19a10 10 0 1 1 17.32 0" />
  </svg>
);

export const AllGoodCardIcon: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export const AppLogoBadge: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <img
    src="./icon-192.png"
    alt=""
    aria-hidden="true"
    width={size}
    height={size}
    style={{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: Math.round(size * 0.24),
      objectFit: "cover",
      flexShrink: 0,
      boxShadow: "0 2px 8px rgba(0,0,0,0.28)"
    }}
  />
);

export const VoiceCharacterIcon: React.FC<{ preset: string; size?: number }> = ({
  preset,
  size = 22
}) => {
  switch (preset) {
    case "ROBOT":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="12" y1="2" x2="12" y2="6" />
          <circle cx="12" cy="2" r="1" fill="currentColor" />
          <rect x="4" y="6" width="16" height="13" rx="3" />
          <circle cx="9" cy="11.5" r="1.4" fill="currentColor" />
          <circle cx="15" cy="11.5" r="1.4" fill="currentColor" />
          <line x1="8.5" y1="15.5" x2="15.5" y2="15.5" />
        </svg>
      );
    case "CHIPMUNK":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 9c-1.5-3 1-6 3.5-4.5C9.5 3.5 14.5 3.5 15.5 4.5 18 3 20.5 6 19 9c1.5 2.5 1 6.5-1.5 8.5-1.8 1.5-9.2 1.5-11 0C4 15.5 3.5 11.5 5 9z" />
          <circle cx="9.5" cy="10.5" r="1.1" fill="currentColor" />
          <circle cx="14.5" cy="10.5" r="1.1" fill="currentColor" />
          <path d="M10.5 14h3v2.2h-3z" fill="currentColor" />
        </svg>
      );
    case "MONSTER":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 8c0-3 2-5 2-5l2.5 2.5h5L17 3s2 2 2 5v7a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6V8z" />
          <path d="M8.5 10l2.2 1.2-2.2 1M15.5 10l-2.2 1.2 2.2 1" />
          <path d="M8 16h8l-1-2-1.5 2-1.5-2-1.5 2-1.5-2z" />
        </svg>
      );
    case "ALIEN":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3c4.5 0 7.5 3.2 7.5 7.5 0 4.8-3.8 10.5-7.5 10.5S4.5 15.3 4.5 10.5C4.5 6.2 7.5 3 12 3z" />
          <ellipse cx="9" cy="11.5" rx="2.1" ry="1.3" transform="rotate(22 9 11.5)" fill="currentColor" />
          <ellipse cx="15" cy="11.5" rx="2.1" ry="1.3" transform="rotate(-22 15 11.5)" fill="currentColor" />
          <path d="M10.5 16.5c1 .6 2 .6 3 0" />
        </svg>
      );
    case "WALKIE":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="9" y1="2" x2="9" y2="7" />
          <rect x="7" y="7" width="10" height="14" rx="2.5" />
          <rect x="9.5" y="9.5" width="5" height="3.5" rx="0.8" />
          <line x1="9.5" y1="16" x2="14.5" y2="16" />
          <line x1="9.5" y1="18.2" x2="14.5" y2="18.2" />
        </svg>
      );
    case "GHOST":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a7 7 0 0 0-7 7v9.5l2.5-2 2.2 2 2.3-2 2.3 2 2.2-2 2.5 2V10a7 7 0 0 0-7-7z" />
          <circle cx="9.5" cy="10.5" r="1.2" fill="currentColor" />
          <circle cx="14.5" cy="10.5" r="1.2" fill="currentColor" />
          <ellipse cx="12" cy="14" rx="1.4" ry="1.8" />
        </svg>
      );
    case "BABY":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <path d="M10.5 4.2c.8-1.6 2.8-1.6 3 .2" />
          <circle cx="9.5" cy="11.5" r="1" fill="currentColor" />
          <circle cx="14.5" cy="11.5" r="1" fill="currentColor" />
          <path d="M10 15.2a2.5 2.5 0 0 0 4 0" />
        </svg>
      );
    case "MEGAPHONE":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 11l14-5v12L3 13v-2z" />
          <path d="M17 9a3 3 0 0 1 0 6" />
          <path d="M7 14l1.5 5h2.5l-1-4.5" />
        </svg>
      );
    case "CYBORG":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <rect x="6.5" y="8.5" width="11" height="4" rx="1.5" fill="currentColor" fillOpacity="0.25" />
          <line x1="8" y1="16" x2="16" y2="16" />
        </svg>
      );
    case "HELIUM":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <ellipse cx="12" cy="9.5" rx="5.5" ry="6.5" />
          <path d="M12 16v6" />
          <path d="M10.5 7.5a2 2 0 0 1 2-2" />
        </svg>
      );
    case "DARTH":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12c0-4.5 3-8 7-8s7 3.5 7 8l2 5.5-4.5 1.5h-9L3 17.5 5 12z" />
          <path d="M8.5 11.5h2.8M12.7 11.5h2.8" />
          <polygon points="12 14 9 18 15 18" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        </svg>
      );
  }
};

export const ShareIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
  </svg>
);

export const CloseIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const KickUserIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="8.5" cy="7" r="4" />
    <line x1="17" y1="9" x2="22" y2="14" />
    <line x1="22" y1="9" x2="17" y2="14" />
  </svg>
);

export const VoiceTargetIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
  </svg>
);

export const CrownHostIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 18h18" />
    <path d="M4 15l2-9 6 4 6-4 2 9z" />
  </svg>
);

export const RecordDotIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="12" r="7" />
  </svg>
);

export const DownloadIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);
