import { useCallback, useState } from 'react';

/** Form values plus per-field errors, with a typed setter per field. */
export function useFormState<T extends Record<string, unknown>>(initial: T) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});

  const setField = useCallback(
    <K extends keyof T>(key: K) =>
      (value: T[K]) => {
        setValues((current) => ({ ...current, [key]: value }));
        // Clear the error for a field as soon as the user changes it.
        setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
      },
    [],
  );

  return { values, setValues, setField, errors, setErrors };
}
