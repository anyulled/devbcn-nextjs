export interface EditionFigure {
  value: string;
  label: string;
}

export const pastEditionFigures: readonly EditionFigure[] = [
  { value: "800+", label: "Attendees" },
  { value: "70+", label: "Speakers" },
  { value: "80+", label: "Sessions" },
  { value: "26+", label: "Sponsors" },
];
