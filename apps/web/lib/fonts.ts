import { IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";

/**
 * Two-font system for the whole app: IBM Plex Sans carries UI copy and
 * headings, JetBrains Mono carries anything "instrument readout" shaped —
 * stage labels, latencies, token streams, JSON. Deliberately not a default
 * system stack; the mono face is doing a lot of the "observability tool"
 * brand work on its own.
 */
export const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

export const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});
