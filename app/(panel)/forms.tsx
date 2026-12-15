import { createTable, linkDevice } from "@/app/actions";
import { ActionForm } from "@/app/client";
import { IconLink, IconPlus } from "@/app/icons";
import { buttonPrimary, input } from "./ui";

/** Alta de una mesa desde cualquier pantalla del panel. */
export function CreateTableForm() {
  return (
    <ActionForm action={createTable} success="Mesa creada" className="flex flex-col gap-4">
      <label>
        <span className="mb-1.5 block text-sm font-medium text-stone-600">Nombre de la mesa</span>
        <input className={input} name="name" placeholder="Mesa 1" maxLength={25} required />
      </label>
      <label>
        <span className="mb-1.5 block text-sm font-medium text-stone-600">Tipo</span>
        <select className={input} name="kind" defaultValue="mesa">
          <option value="mesa">Mesa del salón</option>
          <option value="llevar">Pantalla para llevar</option>
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="mb-1.5 block text-sm font-medium text-stone-600">Personas</span>
          <input className={input} name="seats" type="number" min="1" max="20" defaultValue="4" required />
        </label>
        <label>
          <span className="mb-1.5 block text-sm font-medium text-stone-600">Forma</span>
          <select className={input} name="shape" defaultValue="round">
            <option value="round">Redonda</option>
            <option value="square">Cuadrada</option>
          </select>
        </label>
      </div>
      <p className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500">
        Después puedes moverla y cambiar su tamaño en el diseñador del salón. La pantalla para llevar no sale en
        el plano: cada cliente hace y paga ahí su propio pedido.
      </p>
      <button className={`${buttonPrimary} self-start`}>
        <IconPlus className="size-4" /> Crear mesa
      </button>
    </ActionForm>
  );
}

/** Vincula el código que muestra un ESP32 con una mesa. */
export function LinkDeviceForm({ tables, waiting }: { tables: { id: number; name: string }[]; waiting: string[] }) {
  return (
    <ActionForm action={linkDevice} success="Pantalla vinculada a la mesa" className="flex flex-col gap-4">
      <label>
        <span className="mb-1.5 block text-sm font-medium text-stone-600">Código de la pantalla</span>
        <input
          className={`${input} text-center text-lg font-bold tracking-[0.35em]`}
          name="code"
          placeholder="0000"
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          autoComplete="off"
          required
        />
      </label>
      <label>
        <span className="mb-1.5 block text-sm font-medium text-stone-600">Mesa</span>
        <select className={input} name="tableId" required defaultValue="">
          <option value="" disabled>
            Elige la mesa
          </option>
          {tables.map((table) => (
            <option key={table.id} value={table.id}>
              {table.name}
            </option>
          ))}
        </select>
      </label>
      <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Esperando ahora</p>
        {waiting.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {waiting.map((code) => (
              <span key={code} className="rounded-lg bg-white px-2 py-1 text-sm font-bold tracking-[0.2em] text-stone-700 shadow-sm">
                {code}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-sm text-stone-500">
            Ninguna pantalla está esperando. Enciende el ESP32 y usa el código que muestre.
          </p>
        )}
      </div>
      <button className={`${buttonPrimary} self-start`}>
        <IconLink className="size-4" /> Vincular pantalla
      </button>
    </ActionForm>
  );
}
