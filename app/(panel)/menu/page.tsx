import Image from "next/image";
import { Suspense, type ReactNode } from "react";

import { importMenu, removeProduct, saveProduct, setStock } from "@/app/actions";
import { ActionForm, OptionsInput, PhotoInput } from "@/app/client";
import { DialogButton, MenuTabs } from "@/app/components/ui";
import {
  IconCheckCircle,
  IconMenuBook,
  IconPencil,
  IconPlus,
  IconTrash,
  IconUpload,
} from "@/app/icons";
import { requireStaff } from "@/Libs/Auth";
import { products, type Product } from "@/Libs/Pos";
import { PHOTO_URL_MAX } from "@/Libs/Photo";
import { badge, button, buttonDanger, buttonPrimary, buttonSuccess, card, eyebrow, input } from "../ui";

export const metadata = { title: "Menú" };

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={className}>
      <span className="mb-1.5 block text-sm font-medium text-stone-600">{label}</span>
      {children}
    </label>
  );
}

function ProductForm({ product }: { product?: Product }) {
  const photoUrl = product?.photo && /^https?:\/\//.test(product.photo) ? product.photo : "";
  return (
    <ActionForm
      action={saveProduct}
      success={product ? "Platillo actualizado" : "Platillo agregado al menú"}
      className="grid gap-4 sm:grid-cols-2"
    >
      <input type="hidden" name="id" value={product?.id ?? ""} />
      <input type="hidden" name="hadPhotoUrl" value={photoUrl ? "si" : ""} />
      <Field label="Nombre" className="sm:col-span-2">
        <input className={input} name="name" maxLength={60} required defaultValue={product?.name} placeholder="Tacos al pastor" />
      </Field>
      <Field label="Precio">
        <input
          className={input}
          name="price"
          type="number"
          min="0.01"
          max="100000"
          step="0.01"
          required
          defaultValue={product && product.priceCents / 100}
          placeholder="95.00"
        />
      </Field>
      <Field label="Qué lleva" className="sm:col-span-2">
        <input
          className={input}
          name="description"
          maxLength={200}
          placeholder="Tortilla de maíz, carne al pastor, piña"
          defaultValue={product?.description}
        />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-sm font-medium text-stone-600">Opciones del comensal</legend>
        <OptionsInput options={product?.optionDetails ?? []} />
      </fieldset>
      <Field label="Foto desde un link" className="sm:col-span-2">
        <input
          className={input}
          name="photoUrl"
          type="url"
          maxLength={PHOTO_URL_MAX}
          defaultValue={photoUrl}
          placeholder="https://ejemplo.com/fotos/tacos.jpg"
        />
        <p className="mt-1.5 text-xs text-stone-500">
          Usa la dirección directa de una imagen JPG, PNG o WebP. Si borras el link actual, se quita la foto.
        </p>
      </Field>
      <Field label={product?.photo ? "O cambiarla por un archivo" : "O subir una foto"} className="sm:col-span-2">
        <PhotoInput className={input} />
        <p className="mt-1.5 text-xs text-stone-500">Si eliges un archivo, reemplaza al link.</p>
      </Field>
      <button className={`${buttonPrimary} justify-self-start sm:col-span-2`}>
        {product ? "Guardar cambios" : "Agregar platillo"}
      </button>
    </ActionForm>
  );
}

function ImportMenuForm() {
  return (
    <ActionForm action={importMenu} className="flex flex-col gap-4">
      <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-4 text-sm text-stone-600">
        <p>
          El archivo debe tener las columnas <code className="font-semibold text-stone-800">nombre</code> y{" "}
          <code className="font-semibold text-stone-800">precio</code>. Las columnas{" "}
          <code className="font-semibold text-stone-800">descripcion</code>,{" "}
          <code className="font-semibold text-stone-800">imagen</code> y{" "}
          <code className="font-semibold text-stone-800">opciones</code> son opcionales.
        </p>
        <p className="mt-2 text-xs text-stone-500">
          En opciones sepáralas con <code>|</code>: <code>Sin cebolla</code> se puede quitar,{" "}
          <code>Queso +15.00</code> es un extra con costo y <code>Salsa verde</code> un extra gratis.
        </p>
        <p className="mt-2 text-xs text-stone-500">
          En imagen pega un link http:// o https://. Se aceptan CSV con comas o punto y coma, hasta 500 platillos y 750 KB.
        </p>
        <a href="/menu-ejemplo.csv" download className={`${button} mt-3 bg-white`}>
          Descargar plantilla CSV
        </a>
      </div>
      <Field label="Archivo CSV">
        <input
          className={`${input} cursor-pointer text-sm file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100`}
          name="menuFile"
          type="file"
          accept=".csv,text/csv"
          required
        />
      </Field>
      <p className="text-xs text-stone-500">
        Los platillos nuevos se agregan y los que ya existen (mismo nombre) se actualizan; sin imagen en el archivo, conservan la suya. Si alguna fila tiene un error, no se importa ninguno.
      </p>
      <button className={`${buttonPrimary} self-start`}>
        <IconUpload className="size-4" /> Importar platillos
      </button>
    </ActionForm>
  );
}

function StockForms({ product }: { product: Product }) {
  return (
    <>
      <ActionForm action={setStock} success="Inventario actualizado" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={product.id} />
        <Field label="Cuántos quedan" className="w-36">
          <input
            key={product.stock}
            className={input}
            name="stock"
            type="number"
            min="0"
            max="9999"
            placeholder="Sin límite"
            defaultValue={product.stock ?? ""}
          />
        </Field>
        <button className={button}>Guardar</button>
      </ActionForm>
      <ActionForm action={setStock} success={product.available ? "Platillo marcado como agotado" : "Platillo disponible"}>
        <input type="hidden" name="id" value={product.id} />
        <input type="hidden" name="stock" value={product.available ? "0" : ""} />
        <button className={product.available ? buttonDanger : buttonSuccess}>
          {product.available ? "Marcar agotado" : "Ya hay"}
        </button>
      </ActionForm>
    </>
  );
}

function StockToggle({ product }: { product: Product }) {
  return (
    <ActionForm
      action={setStock}
      success={product.available ? `${product.name} marcado como agotado` : `${product.name} disponible`}
    >
      <input type="hidden" name="id" value={product.id} />
      <input type="hidden" name="stock" value={product.available ? "0" : ""} />
      <button className={product.available ? button : buttonSuccess}>
        {product.available ? "Marcar agotado" : "Ya hay"}
      </button>
    </ActionForm>
  );
}

function ProductCard({ product }: { product: Product }) {
  return (
    <li
      data-soldout={product.available ? "false" : "true"}
      className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-soft transition hover:shadow-lift"
    >
      <div className="flex gap-4 p-4">
        <div className="relative size-24 shrink-0">
          {product.photo ? (
            <Image
              unoptimized
              src={product.photo}
              alt={product.name}
              width={96}
              height={96}
              className={`size-24 rounded-xl object-cover ${product.available ? "" : "grayscale"}`}
            />
          ) : (
            <div className="grid size-24 place-items-center rounded-xl bg-gradient-to-br from-stone-100 to-stone-50 text-stone-400">
              <IconMenuBook className="size-7" />
            </div>
          )}
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
            ${(product.priceCents / 100).toFixed(2)}
          </span>
        </div>

        <div className="flex min-w-0 grow flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <h2 className="min-w-0 truncate text-base font-semibold text-stone-900">{product.name}</h2>
            <span
              className={`${badge} shrink-0 ${
                product.available
                  ? product.stock === null
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {product.available ? (product.stock === null ? "Disponible" : `${product.stock} ${product.stock === 1 ? "restante" : "restantes"}`) : "Agotado"}
            </span>
          </div>

          <p className="line-clamp-2 text-sm text-stone-500">
            {product.description || "Sin descripción"}
          </p>

          {product.options.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {product.options.map((option) => (
                <span
                  key={option}
                  className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500"
                >
                  {option}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 bg-stone-50/60 px-4 py-3">
        <DialogButton
          label="Editar"
          title={product.name}
          description="Cambia los datos, el inventario o quita el platillo del menú."
          className={button}
          icon={<IconPencil className="size-4" />}
        >
          <div className="flex flex-col gap-5">
            <ProductForm product={product} />
            <div className="border-t border-stone-100 pt-4">
              <h3 className="text-sm font-semibold text-stone-900">Inventario</h3>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <StockForms product={product} />
              </div>
            </div>
            <div className="border-t border-stone-100 pt-4">
              <ActionForm
                action={removeProduct}
                success={`${product.name} se quitó del menú`}
                confirm={`¿Quitar ${product.name} del menú? Las cuentas anteriores lo conservan.`}
              >
                <input type="hidden" name="id" value={product.id} />
                <button className={buttonDanger}>
                  <IconTrash className="size-4" /> Quitar del menú
                </button>
              </ActionForm>
            </div>
          </div>
        </DialogButton>
        <StockToggle product={product} />
      </div>
    </li>
  );
}

async function Menu() {
  await requireStaff();
  const menu = await products();
  const available = menu.filter((product) => product.available).length;
  const soldout = menu.length - available;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={eyebrow}>Catálogo</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-stone-900">Menú</h1>
          <p className="mt-1 text-stone-500">
            {menu.length} {menu.length === 1 ? "platillo" : "platillos"} · {available}{" "}
            {available === 1 ? "disponible" : "disponibles"} · {soldout}{" "}
            {soldout === 1 ? "agotado" : "agotados"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <DialogButton
            label="Importar menú"
            title="Importar menú desde CSV"
            description="Agrega varios platillos de una vez y usa links para sus fotos."
            className={button}
            icon={<IconUpload className="size-4" />}
            size="md"
          >
            <ImportMenuForm />
          </DialogButton>
          <DialogButton
            label="Nuevo platillo"
            title="Nuevo platillo"
            description="Agrega un platillo con su precio, opciones y foto."
            className={buttonPrimary}
            icon={<IconPlus className="size-4" />}
          >
            <ProductForm />
          </DialogButton>
        </div>
      </div>

      {menu.length ? (
        <MenuTabs
          counts={{ all: menu.length, available, soldout }}
        >
          {menu.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </MenuTabs>
      ) : (
        <div className={`${card} mt-6 flex flex-col items-center gap-3 py-12 text-center`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-stone-100 text-stone-400">
            <IconMenuBook className="size-6" />
          </span>
          <div>
            <p className="text-base font-semibold text-stone-800">Tu menú está vacío</p>
            <p className="mt-1 max-w-sm text-sm text-stone-500">
              Agrega el primer platillo para que tus comensales puedan pedirlo desde su mesa.
            </p>
          </div>
          <DialogButton
            label="Agregar el primero"
            title="Nuevo platillo"
            className={buttonPrimary}
            icon={<IconCheckCircle className="size-4" />}
          >
            <ProductForm />
          </DialogButton>
        </div>
      )}
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
      <Menu />
    </Suspense>
  );
}
