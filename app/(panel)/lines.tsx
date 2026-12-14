import { IconCheck } from "@/app/icons";
import { money } from "@/Libs/Money";
import { extrasCents, type Item, type Order, type tables } from "@/Libs/Pos";

export function DeviceStatus({ table }: { table: Awaited<ReturnType<typeof tables>>[number] }) {
  if (table.connected) return <span className="font-medium text-emerald-700">Conectado</span>;
  if (table.seenAt)
    return (
      <span className="font-medium text-rose-700">
        Sin conexión desde{" "}
        {new Date(table.seenAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}
      </span>
    );
  return (
    <span className="text-stone-500">
      {table.linkedAt ? "Vinculado, aún no se conecta" : "Sin dispositivo"}
    </span>
  );
}

export function Row({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex justify-between gap-2">
      <span>{label}</span>
      <span className="tabular-nums">{money(cents)}</span>
    </div>
  );
}

/** El descuento de la cuenta, si tiene. */
export function DiscountRow({ order }: { order: Order }) {
  if (!order.discountCents) return null;
  return (
    <Row
      label={order.discountPercent ? `Descuento (${order.discountPercent} %)` : "Descuento"}
      cents={-order.discountCents}
    />
  );
}

/** Un platillo del pedido y, debajo, lo que se le quitó o agregó. */
export function ItemLines({ item }: { item: Item }) {
  return (
    <>
      <Row
        label={`${item.quantity} × ${item.name}`}
        cents={(item.priceCents - extrasCents(item.optionDetails)) * item.quantity}
      />
      <div className="space-y-0.5 pl-4 text-xs text-stone-500">
        {item.optionDetails.map((option, i) =>
          option.priceCents ? (
            <Row key={i} label={`+ ${item.options[i]}`} cents={option.priceCents * item.quantity} />
          ) : (
            <p key={i}>{item.options[i]}</p>
          ),
        )}
        {!item.ordered && (
          <p className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
            Sin ordenar
          </p>
        )}
        {item.delivered && (
          <p className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 print:hidden">
            <IconCheck className="size-3" /> Entregado
          </p>
        )}
      </div>
    </>
  );
}
