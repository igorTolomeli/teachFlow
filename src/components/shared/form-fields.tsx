import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

type FieldChrome = {
  label: string;
  name: string;
  error?: string;
  description?: string;
  /** Distinguishes ids when the same form appears more than once on a page. */
  idPrefix?: string;
};

function ids({ name, idPrefix, error, description }: FieldChrome) {
  const id = idPrefix ? `${idPrefix}-${name}` : name;
  const hintId = `${id}-hint`;
  return { id, hintId, describedBy: error || description ? hintId : undefined };
}

function Hint({ id, error, description }: { id: string; error?: string; description?: string }) {
  if (error) return <FieldError id={id}>{error}</FieldError>;
  if (description) return <FieldDescription id={id}>{description}</FieldDescription>;
  return null;
}

export function TextField({
  label,
  name,
  error,
  description,
  idPrefix,
  ...props
}: FieldChrome & Omit<React.ComponentProps<typeof Input>, "name" | "id">) {
  const { id, hintId, describedBy } = ids({ label, name, error, description, idPrefix });
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} name={name} aria-invalid={!!error} aria-describedby={describedBy} {...props} />
      <Hint id={hintId} error={error} description={description} />
    </Field>
  );
}

export function TextAreaField({
  label,
  name,
  error,
  description,
  idPrefix,
  ...props
}: FieldChrome & Omit<React.ComponentProps<typeof Textarea>, "name" | "id">) {
  const { id, hintId, describedBy } = ids({ label, name, error, description, idPrefix });
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        id={id}
        name={name}
        aria-invalid={!!error}
        aria-describedby={describedBy}
        {...props}
      />
      <Hint id={hintId} error={error} description={description} />
    </Field>
  );
}

export type SelectOption = { value: string; label: string };

export function SelectField({
  label,
  name,
  error,
  description,
  idPrefix,
  options,
  placeholder,
  ...props
}: FieldChrome & {
  options: SelectOption[];
  placeholder?: string;
} & Omit<React.ComponentProps<typeof NativeSelect>, "name" | "id" | "children">) {
  const { id, hintId, describedBy } = ids({ label, name, error, description, idPrefix });
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        name={name}
        aria-invalid={!!error}
        aria-describedby={describedBy}
        {...props}
      >
        {placeholder !== undefined && (
          <NativeSelectOption value="">{placeholder}</NativeSelectOption>
        )}
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Hint id={hintId} error={error} description={description} />
    </Field>
  );
}
