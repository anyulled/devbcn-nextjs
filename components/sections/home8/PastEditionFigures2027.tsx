import { pastEditionFigures } from "@/config/past-edition-figures";

export default function PastEditionFigures2027() {
  return (
    <dl>
      {pastEditionFigures.map(({ value, label }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
