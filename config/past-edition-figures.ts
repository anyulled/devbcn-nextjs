export interface EditionFigure {
  value: string;
  label: string;
}

export const ATTENDEE_COUNT = 600;
export const ATTENDEE_COUNT_LABEL = `${ATTENDEE_COUNT}+`;

export const pastEditionFigures: readonly EditionFigure[] = [
  { value: ATTENDEE_COUNT_LABEL, label: "Attendees" },
  { value: "70+", label: "Speakers" },
  { value: "80+", label: "Sessions" },
  { value: "26+", label: "Sponsors" },
];
