import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "PRYSM — Personal Command Centre", short_name: "PRYSM", description: "Your personal command centre.", start_url: "/", display: "standalone", background_color: "#09090f", theme_color: "#09090f", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }] };
}
