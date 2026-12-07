import * as React from "react";
import { Select } from "@/components/ui/select";
import { NIGERIAN_BANKS } from "@/lib/constants";

/** A dropdown of Nigerian banks. A saved bank that is not in the list still shows. */
export function BankSelect({
  value,
  onChange,
  id,
  ...rest
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "value"> & {
  value: string;
  onChange: (bank: string) => void;
}) {
  const known = (NIGERIAN_BANKS as readonly string[]).includes(value);
  return (
    <Select id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder="Select your bank" {...rest}>
      {!known && value ? <option value={value}>{value}</option> : null}
      {NIGERIAN_BANKS.map((bank) => (
        <option key={bank} value={bank}>
          {bank}
        </option>
      ))}
    </Select>
  );
}
