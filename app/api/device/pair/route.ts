import { respond } from "@/Libs/Api";
import { startPairing } from "@/Libs/Pos";

/** Un ESP32 nuevo pide su token y el código que mostrará en pantalla. */
export const POST = () => respond(startPairing);
