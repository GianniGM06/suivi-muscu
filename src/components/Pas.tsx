/** Réglage au pouce : moins, valeur, plus. La valeur se tape aussi au clavier. */
export function Pas({
  label,
  unite,
  valeur,
  pas,
  min = 0,
  onChange
}: {
  label: string;
  unite: string;
  valeur: number | undefined;
  pas: number;
  min?: number;
  onChange: (v: number | undefined) => void;
}) {
  const bouger = (d: number) => onChange(Math.max(min, Math.round(((valeur ?? 0) + d) * 100) / 100));
  return (
    <div className="pas" role="group" aria-label={label}>
      <button onClick={() => bouger(-pas)} aria-label={`${label} : moins ${pas}`}>−</button>
      <label>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          min={min}
          aria-label={label}
          value={valeur ?? ""}
          placeholder="–"
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Math.max(min, Number(e.target.value)))}
        />
        <span>{unite}</span>
      </label>
      <button onClick={() => bouger(pas)} aria-label={`${label} : plus ${pas}`}>+</button>
    </div>
  );
}
