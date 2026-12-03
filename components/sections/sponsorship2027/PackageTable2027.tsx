import { sponsorshipPackageGroups, sponsorshipTiers, type PackageCell } from "@/config/sponsorship/sponsorship2027";
import { Check, Minus } from "lucide-react";

function PackageValue({ value }: Readonly<{ value: PackageCell }>) {
  if (value === true) {
    return (
      <>
        <Check aria-hidden="true" className="package-2027__icon package-2027__icon--yes" />
        <span className="visually-hidden">Included</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <Minus aria-hidden="true" className="package-2027__icon" />
        <span className="visually-hidden">Not included</span>
      </>
    );
  }
  return <>{value}</>;
}

export default function PackageTable2027() {
  return (
    <div className="package-2027" role="region" aria-labelledby="packages-title" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Benefit</span>
            </th>
            {sponsorshipTiers.map((tier) => (
              <th key={tier} scope="col">
                {tier}
              </th>
            ))}
          </tr>
        </thead>
        {sponsorshipPackageGroups.map(({ name, rows }) => (
          <tbody key={name}>
            <tr className="package-2027__group">
              <th scope="rowgroup" colSpan={sponsorshipTiers.length + 1}>
                {name}
              </th>
            </tr>
            {rows.map(({ feature, note, values }) => (
              <tr key={feature}>
                <th scope="row">
                  {feature}
                  {note && <span className="package-2027__note">{note}</span>}
                </th>
                {values.map((value, index) => (
                  <td key={`${feature}:${sponsorshipTiers.at(index)}`}>
                    <PackageValue value={value} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
