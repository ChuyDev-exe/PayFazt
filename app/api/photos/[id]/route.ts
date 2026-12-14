import { productPhoto } from "@/Libs/Pos";

/** Foto de un platillo. Es pública, como el menú impreso; su URL cambia cuando cambia la foto. */
export async function GET(_: Request, { params }: RouteContext<"/api/photos/[id]">) {
  const photo = await productPhoto(Number((await params).id));
  if (!photo) return Response.json({ error: "El platillo no tiene foto" }, { status: 404 });
  return new Response(photo, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
