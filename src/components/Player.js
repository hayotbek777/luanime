"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Video player: MP4 (native) + HLS (.m3u8, hls.js) + o'zbekcha subtitr (.vtt),
 * resume (davom etgan joydan), progress saqlash, nosoz manbada o'zbekcha xato.
 *
 * Props:
 *  - episode: { videoUrl, subtitleUrl, videoType, resumeSeconds }
 *  - onProgress(seconds, completed, duration)
 */
export default function Player({ episode, onProgress }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const onProgressRef = useRef(onProgress);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [progressPct, setProgressPct] = useState(0);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  const save = (completed = false) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.currentTime)) return;
    try {
      onProgressRef.current?.(video.currentTime, completed, video.duration || 0);
    } catch {}
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !episode?.videoUrl) return;
    setError("");

    let destroyed = false;
    const isHls = episode.videoType === "hls" || /\.m3u8(\?.*)?$/i.test(episode.videoUrl);
    let hls = null;

    const handleLoaded = () => {
      const startAt = Number(episode.resumeSeconds || 0);
      if (startAt > 5 && Number.isFinite(video.duration) && startAt < video.duration - 10) {
        try {
          video.currentTime = startAt;
        } catch {}
      }
    };

    const handleError = () => {
      if (!destroyed) {
        setError(
          "Videoni yuklab bo'lmadi. Havola ishlamayapti yoki format qo'llab-quvvatlanmaydi. Boshqa epizodni tanlab ko'ring."
        );
      }
    };

    video.addEventListener("loadedmetadata", handleLoaded);
    video.addEventListener("error", handleError);

    if (isHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
      // Hls.js ni faqat kerak bo'lganda yuklaymiz
      import("hls.js")
        .then((mod) => {
          if (destroyed || !videoRef.current) return;
          const Hls = mod.default;
          if (Hls.isSupported()) {
            hls = new Hls({ enableWorker: true });
            hlsRef.current = hls;
            hls.loadSource(episode.videoUrl);
            hls.attachMedia(videoRef.current);
            hls.on(Hls.Events.ERROR, (_event, data) => {
              if (data?.fatal && !destroyed) handleError();
            });
          } else {
            handleError();
          }
        })
        .catch(() => handleError());
    } else {
      video.src = episode.videoUrl;
    }

    // Har 5 soniyada progressni saqlash
    const timer = setInterval(() => {
      if (video && !video.paused && !video.ended) save(false);
    }, 5000);

    const onPause = () => save(false);
    const onEnded = () => save(true);
    const onTime = () => {
      if (video.duration > 0) setProgressPct((video.currentTime / video.duration) * 100);
    };
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    video.addEventListener("timeupdate", onTime);

    return () => {
      destroyed = true;
      clearInterval(timer);
      // Epizod almashganda oxirgi holatni saqlash
      save(false);
      video.removeEventListener("loadedmetadata", handleLoaded);
      video.removeEventListener("error", handleError);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("timeupdate", onTime);
      if (hls) {
        try { hls.destroy(); } catch {}
        hlsRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episode?._id, episode?.videoUrl, retryKey]);

  if (!episode?.videoUrl) {
    return (
      <div className="player-wrap player-wrap--empty">
        <p>Video manbasi ko'rsatilmagan.</p>
      </div>
    );
  }

  return (
    <div className="player-wrap">
      <video
        key={`${episode._id}-${retryKey}`}
        ref={videoRef}
        className="player"
        controls
        playsInline
        preload="metadata"
        poster={episode.posterUrl || undefined}
        crossOrigin="anonymous"
      >
        {episode.subtitleUrl ? (
          <track
            kind="subtitles"
            src={episode.subtitleUrl}
            srcLang="uz"
            label="O'zbekcha"
            default
          />
        ) : null}
      </video>
      <div className="player-progress" aria-hidden="true">
        <div className="player-progress__bar" style={{ width: `${Math.min(100, progressPct)}%` }} />
      </div>
      {error ? (
        <div className="player-error" role="alert">
          <p>⚠️ {error}</p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setError("");
              setRetryKey((k) => k + 1);
            }}
          >
            Qayta urinish
          </button>
        </div>
      ) : null}
    </div>
  );
}
