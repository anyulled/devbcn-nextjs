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
  venueAuditorium: {
    src: "/assets/img/all-images/venue/wtc-auditorio.webp",
    depthSrc: "/assets/img/depth/wtc-auditorio.depth.png",
  },
  boothConversation: {
    src: "/assets/img/sponsorship/booth-conversation.jpg",
    depthSrc: "/assets/img/depth/booth-conversation.depth.png",
  },
  boothCrowd: {
    src: "/assets/img/sponsorship/booth-crowd.jpg",
    depthSrc: "/assets/img/depth/booth-crowd.depth.png",
  },
  boothDemo: {
    src: "/assets/img/sponsorship/booth-demo.jpg",
    depthSrc: "/assets/img/depth/booth-demo.depth.png",
  },
  sponsorArea: {
    src: "/assets/img/sponsorship/sponsor-area.jpg",
    depthSrc: "/assets/img/depth/sponsor-area.depth.png",
  },
} as const satisfies Record<string, ParallaxPhotoSource>;
