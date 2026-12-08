"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { edition2027 } from "@/config/editions/2027";

const DESKTOP_BREAKPOINT = 992;

export default function HeroVideo2027() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoSource, setVideoSource] = useState<string | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const showVideoWindow = hasPlayed && Boolean(videoSource) && !videoFailed;

  useEffect(() => {
    const desktopQuery = globalThis.window.matchMedia(`(min-width: ${DESKTOP_BREAKPOINT}px) and (pointer: fine)`);
    const reducedMotionQuery = globalThis.window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (globalThis.navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const isSaveData = Boolean(connection?.saveData);
    const state = { triggered: false };

    const updateVideoSource = () => {
      if (reducedMotionQuery.matches || isSaveData) {
        videoRef.current?.pause();
        setVideoSource(null);
        setIsPlaying(false);
        return;
      }
      if (state.triggered) {
        setVideoSource(desktopQuery.matches ? edition2027.hero.desktopVideo : edition2027.hero.mobileVideo);
      }
    };

    if (reducedMotionQuery.matches || isSaveData) {
      return undefined;
    }

    const cleanupTimeouts: Array<() => void> = [];
    const interactionEvents: Array<keyof WindowEventMap> = ["pointerdown", "scroll", "keydown", "touchstart"];

    const triggerVideo = () => {
      if (state.triggered) {
        return;
      }
      state.triggered = true;
      cleanupTimeouts.forEach((cancel) => cancel());
      interactionEvents.forEach((eventName) => globalThis.window.removeEventListener(eventName, triggerVideo));
      updateVideoSource();
    };

    // Defer background video download until user interaction or well after initial load so it doesn't compete with LCP/TBT.
    const scheduleVideo = () => {
      if (state.triggered) {
        return;
      }
      const id = setTimeout(triggerVideo, 5000);
      cleanupTimeouts.push(() => clearTimeout(id));
    };

    interactionEvents.forEach((eventName) => globalThis.window.addEventListener(eventName, triggerVideo, { once: true, passive: true }));

    if (document.readyState === "complete") {
      scheduleVideo();
    } else {
      globalThis.window.addEventListener("load", scheduleVideo, { once: true });
    }

    desktopQuery.addEventListener("change", updateVideoSource);
    reducedMotionQuery.addEventListener("change", updateVideoSource);
    return () => {
      cleanupTimeouts.forEach((cancel) => cancel());
      interactionEvents.forEach((eventName) => globalThis.window.removeEventListener(eventName, triggerVideo));
      globalThis.window.removeEventListener("load", scheduleVideo);
      desktopQuery.removeEventListener("change", updateVideoSource);
      reducedMotionQuery.removeEventListener("change", updateVideoSource);
    };
  }, []);

  const togglePlayback = async () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      setUserPaused(false);
      try {
        await video.play();
      } catch {
        setIsPlaying(false);
      }
    } else {
      setUserPaused(true);
      video.pause();
    }
  };

  return (
    <div className="hero8-video__media" data-visible={showVideoWindow}>
      <div className="hero8-video__fallback" aria-hidden="true" />
      {videoSource && !videoFailed && (
        <video
          ref={videoRef}
          key={videoSource}
          className="hero8-video"
          autoPlay={!userPaused}
          loop
          muted
          playsInline
          preload="metadata"
          src={videoSource}
          onPlay={() => {
            setIsPlaying(true);
            setHasPlayed(true);
          }}
          onPause={() => setIsPlaying(false)}
          onError={() => {
            setVideoFailed(true);
            setIsPlaying(false);
          }}
        />
      )}
      <div className="hero8-video__overlay" />
      {videoSource && !videoFailed && (
        <button
          className="hero8-video__control"
          type="button"
          onClick={() => void togglePlayback()}
          aria-label={isPlaying ? "Pause background video" : "Play background video"}
        >
          {isPlaying ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}
