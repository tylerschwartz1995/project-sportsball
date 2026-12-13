import { ChartFilterButton, ChartFilterGroup } from "@/components/charts/chart-controls";

export function GameChoices<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (next: T) => void;
}) {
  return (
    <ChartFilterGroup label={label}>
      {options.map(([key, text]) => (
        <ChartFilterButton key={key} label={text} active={value === key} onClick={() => onChange(key)} />
      ))}
    </ChartFilterGroup>
  );
}
