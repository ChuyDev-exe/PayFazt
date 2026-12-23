import Link from "next/link";

import { ChairsShape, TableShape, type TableTone } from "./table-shape";

export type FloorTable = {
  id: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: "round" | "square";
  seats: number;
  tone: TableTone;
  caption?: string;
  amount?: string;
  href?: string;
};

export type FloorChair = {
  id: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  seats: number;
};

/** Plano del salón: mesas en su lugar, coloreadas según su estado. */
export function FloorPlan({ tables, chairs = [] }: { tables: FloorTable[]; chairs?: FloorChair[] }) {
  const width = Math.max(
    1000,
    ...tables.map((table) => table.x + table.w + 80),
    ...chairs.map((chair) => chair.x + chair.w + 80),
  );
  const height = Math.max(
    620,
    ...tables.map((table) => table.y + table.h + 80),
    ...chairs.map((chair) => chair.y + chair.h + 80),
  );

  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl border border-stone-200 bg-[radial-gradient(circle_at_1px_1px,rgb(120_113_108/0.16)_1px,transparent_0)] [background-size:22px_22px]"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {chairs.map((chair) => (
        <div
          key={`chairs-${chair.id}`}
          title={`${chair.label} · ${chair.seats} sillas`}
          className="absolute p-1"
          style={{
            left: `${(chair.x / width) * 100}%`,
            top: `${(chair.y / height) * 100}%`,
            width: `${(chair.w / width) * 100}%`,
            height: `${(chair.h / height) * 100}%`,
          }}
        >
          <ChairsShape label={chair.label} seats={chair.seats} />
        </div>
      ))}
      {tables.map((table) => {
        const style = {
          left: `${(table.x / width) * 100}%`,
          top: `${(table.y / height) * 100}%`,
          width: `${(table.w / width) * 100}%`,
          height: `${(table.h / height) * 100}%`,
        };
        const content = (
          <TableShape
            name={table.name}
            shape={table.shape}
            seats={table.seats}
            tone={table.tone}
            caption={table.caption}
            amount={table.amount}
          />
        );
        const title = table.caption ? `${table.name} · ${table.caption}` : table.name;
        return table.href ? (
          <Link
            key={table.id}
            href={table.href}
            title={title}
            className="absolute p-1 transition-[filter] hover:brightness-95 focus-visible:z-10"
            style={style}
          >
            {content}
          </Link>
        ) : (
          <div key={table.id} title={title} className="absolute p-1" style={style}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
