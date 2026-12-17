/** @jsxImportSource react */
import Select from 'react-select';

export interface FruitOption {
  value: string;
  label: string;
}

/** react-select, styled by Emotion. The value lives in Fluixi; the select only reports changes. */
export function FruitSelect(props: {
  options: FruitOption[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <Select
      inputId="fruit"
      // A fixed id: the server and the browser must give the same markup.
      instanceId="fruit"
      options={props.options}
      value={props.options.find((option) => option.value === props.value) ?? null}
      onChange={(option) => props.onChange(option?.value ?? null)}
      isClearable
    />
  );
}
