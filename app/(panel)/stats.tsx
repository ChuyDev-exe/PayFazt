/** Cifras de la parte de arriba de una pantalla, en una sola franja. */
export function Stats({ items }: { items: { label: string; value: string | number; hint?: string }[] }) {
  return (
    <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-stone-200 bg-stone-200 xl:grid-cols-4">
      {items.map(({ label, value, hint }) => (
        <div key={label} className="min-w-0 bg-white px-4 py-3 sm:px-5 sm:py-4">
          <dt className="truncate text-sm text-stone-500">{label}</dt>
          <dd className="mt-1 truncate text-xl font-semibold tabular-nums text-stone-900 sm:text-2xl">{value}</dd>
          {hint && <dd className="mt-0.5 truncate text-xs text-stone-500">{hint}</dd>}
        </div>
      ))}
    </dl>
  );
}
