import React from 'react';

interface IsolatedYouTubeIframeProps {
  iframeKey: string;
  src: string;
  title: string;
  className: string;
  style?: React.CSSProperties;
  allow: string;
  allowFullScreen?: boolean;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  iframeRef?: React.RefObject<HTMLIFrameElement | null>;
  onLoad?: () => void;
  onError?: () => void;
}

export const IsolatedYouTubeIframe = React.memo<IsolatedYouTubeIframeProps>(
  ({
    iframeKey,
    src,
    title,
    className,
    style,
    allow,
    allowFullScreen = false,
    referrerPolicy = 'strict-origin-when-cross-origin',
    iframeRef,
    onLoad,
    onError,
  }) => {
    return (
      <iframe
        ref={iframeRef}
        key={iframeKey}
        src={src}
        title={title}
        style={style}
        onLoad={onLoad}
        onError={onError}
        referrerPolicy={referrerPolicy}
        allow={allow}
        allowFullScreen={allowFullScreen}
        className={`${className} transform-gpu`}
      />
    );
  }
);

IsolatedYouTubeIframe.displayName = 'IsolatedYouTubeIframe';

export interface IsolatedHtml5VideoProps {
  videoKey: string;
  src?: string;
  poster?: string;
  className: string;
  style?: React.CSSProperties;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  controls?: boolean;
  playsInline?: boolean;
  preload?: string;
  crossOrigin?: "" | "anonymous" | "use-credentials";
  disableCrossOrigin?: boolean;
  videoRef?: React.Ref<HTMLVideoElement>;
  onLoadStart?: () => void;
  onLoadedMetadata?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onDurationChange?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onLoadedData?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onCanPlay?: () => void;
  onPlaying?: () => void;
  onPlay?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onTimeUpdate?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onSeeking?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onSeeked?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onWaiting?: () => void;
  onStalled?: () => void;
  onError?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onPause?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onEnded?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
}

export const IsolatedHtml5Video = React.memo<IsolatedHtml5VideoProps>(
  ({
    videoKey,
    src,
    poster,
    className,
    style,
    autoPlay = true,
    loop = false,
    muted = false,
    controls = true,
    playsInline = true,
    preload = 'auto',
    videoRef,
    onLoadStart,
    onLoadedMetadata,
    onDurationChange,
    onLoadedData,
    onCanPlay,
    onPlaying,
    onPlay,
    onTimeUpdate,
    onSeeking,
    onSeeked,
    onWaiting,
    onStalled,
    onError,
    onPause,
    onEnded,
  }) => {
    const cleanSrc = typeof src === 'string' ? src.trim() : '';
    return (
      <video
        ref={videoRef}
        key={videoKey}
        src={cleanSrc || undefined}
        poster={poster || undefined}
        controls={controls}
        playsInline={playsInline}
        preload={preload}
        autoPlay={autoPlay}
        loop={loop ? true : undefined}
        muted={muted}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          ...style,
        }}
        {...({ referrerPolicy: 'no-referrer' } as React.VideoHTMLAttributes<HTMLVideoElement>)}
        onLoadStart={onLoadStart}
        onLoadedMetadata={onLoadedMetadata}
        onDurationChange={onDurationChange}
        onLoadedData={onLoadedData}
        onCanPlay={onCanPlay}
        onPlaying={onPlaying}
        onPlay={onPlay}
        onTimeUpdate={onTimeUpdate}
        onSeeking={onSeeking}
        onSeeked={onSeeked}
        onWaiting={onWaiting}
        onStalled={onStalled}
        onError={onError}
        onPause={onPause}
        onEnded={onEnded}
        className={`w-full h-full object-cover ${className} transform-gpu`}
      />
    );
  }
);

IsolatedHtml5Video.displayName = 'IsolatedHtml5Video';
