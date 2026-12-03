import type { DetailedHTMLProps, HTMLAttributes } from "react";

interface ImgAutoParallaxAttributes extends HTMLAttributes<HTMLElement> {
  src?: string;
  alt?: string;
  "src-depth"?: string;
  trigger?: string;
  strength?: number;
  "focus-depth"?: number;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "img-auto-parallax": DetailedHTMLProps<ImgAutoParallaxAttributes, HTMLElement>;
    }
  }
}
