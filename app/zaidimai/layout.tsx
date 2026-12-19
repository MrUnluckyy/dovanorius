import type { Metadata } from "next";
import { Bungee, Nunito, Shrikhand, VT323 } from "next/font/google";
import "./party.css";

// Skin fonts (lib/party/theme.ts). Noriuto uses the app's own Bricolage + Instrument Sans.
const bungee = Bungee({ subsets: ["latin", "latin-ext"], variable: "--font-bungee", weight: "400" });
const vt323 = VT323({ subsets: ["latin", "latin-ext"], variable: "--font-vt323", weight: "400" });
const shrikhand = Shrikhand({ subsets: ["latin", "latin-ext"], variable: "--font-shrikhand", weight: "400" });
// Sweater body face. Was Fredoka, which has no ą č ę ė į ų ū (only š ž), so those fell back to a serif
// mid-word. A "latin-ext" subset is not proof: Baloo 2 lists ū but draws its macron over the next letter.
// Check any new face by rendering "ąčęėįšųūž ĄČĘĖĮŠŲŪŽ" large before using it.
const rounded = Nunito({ subsets: ["latin", "latin-ext"], variable: "--font-rounded", weight: ["400", "600", "700", "800"] });

export const metadata: Metadata = { title: "NoriuTo - Žaidimų vakaras" };

export default function PartyLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${bungee.variable} ${vt323.variable} ${shrikhand.variable} ${rounded.variable}`}>{children}</div>;
}
