import type { Metadata } from "next";
import { Bungee, Fredoka, Shrikhand, VT323 } from "next/font/google";
import "./party.css";

// Skin fonts (lib/party/theme.ts). Noriuto uses the app's own Bricolage + Instrument Sans.
const bungee = Bungee({ subsets: ["latin", "latin-ext"], variable: "--font-bungee", weight: "400" });
const vt323 = VT323({ subsets: ["latin", "latin-ext"], variable: "--font-vt323", weight: "400" });
const shrikhand = Shrikhand({ subsets: ["latin", "latin-ext"], variable: "--font-shrikhand", weight: "400" });
const fredoka = Fredoka({ subsets: ["latin", "latin-ext"], variable: "--font-fredoka", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = { title: "NoriuTo - Žaidimų vakaras" };

export default function PartyLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${bungee.variable} ${vt323.variable} ${shrikhand.variable} ${fredoka.variable}`}>{children}</div>;
}
