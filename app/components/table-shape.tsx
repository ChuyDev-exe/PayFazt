export type TableTone = "free" | "open" | "paying" | "cash" | "neutral" | "selected";

const tones: Record<TableTone, { body: string; chair: string; dot: string; caption: string }> = {
  free: {
    // Tranquila a propósito: resaltan las mesas que necesitan algo.
    body: "border-stone-300 bg-white text-stone-700",
    chair: "bg-stone-200 ring-1 ring-stone-300",
    dot: "bg-emerald-500",
    caption: "text-emerald-700",
  },
  open: {
    body: "border-amber-300 bg-amber-50 text-amber-950",
    chair: "bg-amber-200 ring-1 ring-amber-300",
    dot: "bg-amber-500",
    caption: "text-amber-700",
  },
  paying: {
    body: "border-sky-300 bg-sky-50 text-sky-950",
    chair: "bg-sky-200 ring-1 ring-sky-300",
    dot: "bg-sky-500",
    caption: "text-sky-700",
  },
  cash: {
    body: "border-violet-300 bg-violet-50 text-violet-950",
    chair: "bg-violet-200 ring-1 ring-violet-300",
    dot: "bg-violet-500",
    caption: "text-violet-700",
  },
  neutral: {
    body: "border-stone-300 bg-white text-stone-900",
    chair: "bg-stone-200 ring-1 ring-stone-300",
    dot: "bg-stone-400",
    caption: "text-stone-500",
  },
  selected: {
    body: "border-brand-500 bg-brand-50 text-brand-950 ring-4 ring-brand-500/20",
    chair: "bg-brand-200 ring-1 ring-brand-300",
    dot: "bg-brand-500",
    caption: "text-brand-700",
  },
};

/** Una mesa vista desde arriba, con sus sillas alrededor. */
export function TableShape({
  name,
  shape,
  seats,
  tone = "neutral",
  caption,
  amount,
  className = "",
}: {
  name: string;
  shape: "round" | "square";
  seats: number;
  tone?: TableTone;
  caption?: string;
  amount?: string;
  className?: string;
}) {
  const style = tones[tone];
  const total = Math.min(Math.max(seats, 1), 16);

  const chairs =
    shape === "round"
      ? Array.from({ length: total }, (_, i) => {
          const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
          return {
            left: `${50 + Math.cos(angle) * 50}%`,
            top: `${50 + Math.sin(angle) * 50}%`,
          };
        })
      : [...Array(total)].map((_, i) => {
          const top = i < Math.ceil(total / 2);
          const index = top ? i : i - Math.ceil(total / 2);
          const count = top ? Math.ceil(total / 2) : Math.floor(total / 2);
          return {
            left: `${((index + 1) / (count + 1)) * 100}%`,
            top: top ? "0%" : "100%",
          };
        });

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center border-2 ${style.body} ${
        shape === "round" ? "rounded-full" : "rounded-2xl"
      } ${className}`}
    >
      {chairs.map((chair, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ${style.chair}`}
          style={chair}
        />
      ))}
      <div className="relative z-10 flex max-w-full flex-col items-center px-1.5 text-center">
        <span className="max-w-full truncate text-xs font-semibold leading-tight sm:text-sm">
          {name}
        </span>
        {caption && (
          <span className={`mt-0.5 max-w-full truncate text-[11px] font-medium leading-tight ${style.caption}`}>
            {caption}
          </span>
        )}
        {amount && <span className="mt-0.5 max-w-full truncate text-xs font-semibold leading-tight tabular-nums">{amount}</span>}
      </div>
      <span
        aria-hidden="true"
        className={`absolute right-1.5 top-1.5 size-1.5 rounded-full ${style.dot}`}
      />
    </div>
  );
}

const chairTones = {
  neutral: {
    body: "border-stone-300 bg-stone-100/50",
    chair: "border-stone-400 bg-white text-stone-500",
    label: "text-stone-500",
  },
  selected: {
    body: "border-brand-500 bg-brand-50 ring-4 ring-brand-500/20",
    chair: "border-brand-500 bg-white text-brand-500",
    label: "text-brand-700",
  },
};

/** Solo sillas: un grupo de asientos sin mesa (barra, espera). */
export function ChairsShape({
  label,
  seats,
  tone = "neutral",
  className = "",
}: {
  label?: string;
  seats: number;
  tone?: keyof typeof chairTones;
  className?: string;
}) {
  const style = chairTones[tone];
  const total = Math.min(Math.max(seats, 1), 20);
  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-1.5 ${style.body} ${className}`}
    >
      <div className="flex max-w-full flex-wrap items-center justify-center gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={`grid size-4 place-items-center rounded-[5px] border-2 shadow-sm ${style.chair}`}
          >
            <span className="h-0.5 w-2 rounded-full bg-current opacity-40" />
          </span>
        ))}
      </div>
      {label && (
        <span className={`max-w-full truncate text-[10px] font-semibold ${style.label}`}>
          {label}
        </span>
      )}
    </div>
  );
}
