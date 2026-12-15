"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession, requireStaff } from "@/Libs/Auth";
import * as pos from "@/Libs/Pos";
import { MENU_IMPORT_MAX_BYTES, MenuImportError, parseMenuCsv } from "@/Libs/MenuImport";

type State = { error?: string; message?: string };

/** Ejecuta un cambio del personal; los errores de captura se muestran en el formulario. */
async function staff(change: () => unknown, refresh = true): Promise<State> {
  await requireStaff();
  try {
    await change();
  } catch (error) {
    if (error instanceof pos.PosError || error instanceof MenuImportError) return { error: error.message };
    throw error;
  }
  if (refresh) revalidatePath("/", "layout");
  return {};
}

export async function logout() {
  await endSession();
  redirect("/login");
}

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function saveProduct(_: State, form: FormData) {
  // OptionsInput manda un valor de cada campo por opción.
  const values = (name: string) => form.getAll(name).map(String);
  const prices = values("optionPrice");
  const included = values("optionIncluded");
  const file = form.get("photo");
  const photo = file instanceof File && file.size ? new Uint8Array(await file.arrayBuffer()) : undefined;
  const enteredUrl = text(form, "photoUrl");
  // Un archivo nuevo tiene prioridad. Borrar el link de una foto remota la quita;
  // un campo vacío en una foto subida anteriormente la conserva.
  const photoUrl = photo ? undefined : enteredUrl || (text(form, "hadPhotoUrl") ? null : undefined);
  return staff(async () =>
    pos.saveProduct(
      Number(form.get("id")) || null,
      {
        name: text(form, "name"),
        description: text(form, "description"),
        priceCents: Math.round(Number(form.get("price")) * 100),
        options: values("optionName").map((name, i) => ({
          name: name.trim(),
          priceCents: Math.round(Number(prices[i]) * 100),
          included: included[i] === "si",
        })),
      },
      photo,
      photoUrl,
    ),
  );
}

export async function importMenu(_: State, form: FormData) {
  let count = { added: 0, updated: 0 };
  const state = await staff(async () => {
    const file = form.get("menuFile");
    if (!(file instanceof File) || !file.size) throw new pos.PosError(422, "Elige un archivo CSV");
    if (file.size > MENU_IMPORT_MAX_BYTES)
      throw new pos.PosError(422, `El archivo no puede pesar más de ${MENU_IMPORT_MAX_BYTES / 1000} KB`);
    const entries = parseMenuCsv(await file.text());
    count = await pos.importProducts(entries);
  });
  if (state.error) return state;
  const parts = [
    count.added && `${count.added} ${count.added === 1 ? "platillo nuevo" : "platillos nuevos"}`,
    count.updated && `${count.updated} ${count.updated === 1 ? "actualizado" : "actualizados"}`,
  ].filter(Boolean);
  return { ...state, message: `Menú importado: ${parts.join(" y ")}` };
}

export async function setStock(_: State, form: FormData) {
  const stock = text(form, "stock");
  return staff(() => pos.setStock(Number(form.get("id")), stock ? Number(stock) : null));
}

export async function removeProduct(_: State, form: FormData) {
  return staff(() => pos.removeProduct(Number(form.get("id"))));
}

export async function createTable(_: State, form: FormData) {
  const seats = Number(form.get("seats"));
  const shape = form.get("shape") === "square" ? "square" : "round";
  const kind = form.get("kind") === "llevar" ? "llevar" : "mesa";
  return staff(() => pos.createTable(text(form, "name"), { seats: seats || undefined, shape }, kind));
}

/** El diseñador guarda todos los lugares juntos, sin recargar la página. */
export async function saveLayout(entries: { id: number; x: number; y: number; w: number; h: number }[]) {
  return staff(() => pos.saveLayout(entries), false);
}

export async function saveTableDesign(
  id: number,
  patch: Partial<pos.TableDesign> & { name?: string },
) {
  return staff(() => pos.updateTable(id, patch), false);
}

export async function addTableDesign(name: string, seats: number, shape: pos.TableShape) {
  await requireStaff();
  try {
    const table = await pos.createTable(name.trim(), { seats, shape });
    return {
      table: {
        id: table.id, name: table.name, x: table.x, y: table.y,
        w: table.w, h: table.h, shape: table.shape, seats: table.seats,
      },
    };
  } catch (error) {
    if (error instanceof pos.PosError) return { error: error.message };
    throw error;
  }
}

export async function deleteTableDesign(id: number) {
  return staff(() => pos.deleteTable(id), false);
}

/** Sillas sueltas del plano, sin mesa ni cuenta. */
export async function saveChairLayout(entries: { id: number; x: number; y: number; w: number; h: number }[]) {
  return staff(() => pos.saveChairLayout(entries), false);
}

export async function addChairGroup(label: string, seats: number) {
  await requireStaff();
  try {
    const group = await pos.createChairGroup(label, seats);
    return {
      group: {
        id: group.id, label: group.label, x: group.x, y: group.y,
        w: group.w, h: group.h, seats: group.seats,
      },
    };
  } catch (error) {
    if (error instanceof pos.PosError) return { error: error.message };
    throw error;
  }
}

export async function saveChairGroup(
  id: number,
  patch: Partial<pos.ChairDesign> & { label?: string },
) {
  return staff(() => pos.updateChairGroup(id, patch), false);
}

export async function deleteChairGroup(id: number) {
  return staff(() => pos.deleteChairGroup(id), false);
}

/** Datos del restaurante que se usan en el panel y en el ticket. */
export async function saveRestaurantSettings(_: State, form: FormData) {
  const current = await pos.restaurant();
  const field = (name: string, fallback: string) =>
    form.has(name) ? text(form, name) : fallback;
  return staff(() =>
    pos.saveRestaurant({
      name: field("name", current.name),
      address: field("address", current.address),
      phone: field("phone", current.phone),
      rfc: field("rfc", current.rfc),
      ticketFooter: field("ticketFooter", current.ticketFooter),
    }),
  );
}

export async function linkDevice(_: State, form: FormData) {
  return staff(() => pos.linkDevice(text(form, "code"), Number(form.get("tableId"))));
}

export async function payAtCounter(_: State, form: FormData) {
  return staff(() => pos.payAtCounter(Number(form.get("id"))));
}

export async function cancelOrder(_: State, form: FormData) {
  return staff(() => pos.cancelOrder(Number(form.get("id"))));
}

export async function setDiscount(_: State, form: FormData) {
  const id = Number(form.get("id"));
  const value = Number(form.get("value"));
  return staff(() =>
    form.get("kind") === "percent" ? pos.setDiscount(id, value, null) : pos.setDiscount(id, null, Math.round(value * 100)),
  );
}

export async function chargeShare(_: State, form: FormData) {
  // Un campo qty-<id del platillo> por cada platillo que falta pagar.
  const selection = [...form.entries()]
    .filter(([key, value]) => key.startsWith("qty-") && Number(value) > 0)
    .map(([key, value]) => ({ itemId: Number(key.slice(4)), quantity: Number(value) }));
  const method = form.get("method");
  // El celular solo cuenta si tocaron "Enviar al celular"; se aceptan espacios y guiones.
  const phone = method === "celular" ? text(form, "phone").replace(/[\s-]/g, "") : undefined;
  return staff(() =>
    pos.chargeShare(Number(form.get("id")), Number(form.get("tipPercent")), selection, method === "efectivo" ? "efectivo" : "codi", phone),
  );
}

export async function payShareInCash(_: State, form: FormData) {
  return staff(() => pos.payShareInCash(Number(form.get("id"))));
}

export async function cancelShare(_: State, form: FormData) {
  return staff(() => pos.cancelShare(Number(form.get("id"))));
}

export async function confirmCash(_: State, form: FormData) {
  return staff(() => pos.confirmCash(Number(form.get("id"))));
}

export async function cancelCharge(_: State, form: FormData) {
  return staff(() => pos.cancelPayment(Number(form.get("tableId"))));
}

export async function markReady(_: State, form: FormData) {
  return staff(() => pos.markReady(Number(form.get("id"))));
}

export async function pickUp(_: State, form: FormData) {
  return staff(() => pos.pickUp(Number(form.get("id"))));
}

export async function placeOrder(_: State, form: FormData) {
  return staff(() => pos.placeOrder(Number(form.get("tableId"))));
}

export async function assignTable(_: State, form: FormData) {
  return staff(() => pos.assignTable(Number(form.get("tableId"))));
}

export async function releaseTable(_: State, form: FormData) {
  return staff(() => pos.releaseTable(Number(form.get("tableId"))));
}

export async function deliver(_: State, form: FormData) {
  return staff(() => pos.deliver(Number(form.get("id")), JSON.parse(text(form, "items"))));
}

export async function addItem(_: State, form: FormData) {
  const number = (name: string) => Number(form.get(name));
  return staff(() =>
    pos.addItem(number("tableId"), number("productId"), number("quantity"), form.getAll("options"), true),
  );
}

export async function setQuantity(_: State, form: FormData) {
  const number = (name: string) => Number(form.get(name));
  return staff(() => pos.updateItem(number("tableId"), number("itemId"), number("quantity"), undefined, true));
}

export async function restartDevice(_: State, form: FormData) {
  return staff(() => pos.restartDevice(Number(form.get("id"))));
}

export async function unlinkDevice(_: State, form: FormData) {
  return staff(() => pos.unlinkDevice(Number(form.get("id"))));
}
