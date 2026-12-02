export interface ParallaxPhotoSource {
  src: string;
  depthSrc: string;
}

export const PARALLAX_PHOTOS = {
  ama: {
    src: "/assets/img/features/ama-session-discussion.jpg",
    depthSrc: "/assets/img/depth/ama-session-discussion.depth.png",
  },
  mentoring: {
    src: "/assets/img/features/speaking-mentoring-session.jpg",
    depthSrc: "/assets/img/depth/speaking-mentoring-session.depth.png",
  },
  venue: {
    src: "/assets/img/all-images/venue/wtc.webp",
    depthSrc: "/assets/img/depth/wtc.depth.png",
  },
} as const satisfies Record<string, ParallaxPhotoSource>;
