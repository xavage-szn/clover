import type { MetadataRoute } from "next";

/** Lets Clover be saved to the home screen and open like an app, with no browser bars. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Clover",
    short_name: "Clover",
    description: "Invest in small agro businesses, lend, and trade company shares.",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#eef9f2",
    theme_color: "#eef9f2",
    icons: [
      { src: "/Favicon.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/Favicon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/Favicon.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
