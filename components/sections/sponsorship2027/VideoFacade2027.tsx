"use client";

import { Play } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

interface VideoFacade2027Props {
  videoId: string;
  title: string;
}

// The YouTube player costs about 1 MB of script, so it only loads once someone asks to watch.
export default function VideoFacade2027({ videoId, title }: Readonly<VideoFacade2027Props>) {
  const [isPlaying, setIsPlaying] = useState(false);

  if (isPlaying) {
    return (
      <div className="video-2027">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    );
  }

  return (
    <button type="button" className="video-2027 video-2027--facade" onClick={() => setIsPlaying(true)}>
      <Image src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" fill sizes="(max-width: 767px) 100vw, 60vw" />
      <span className="video-2027__play">
        <Play aria-hidden="true" />
        Play video: {title}
      </span>
    </button>
  );
}
