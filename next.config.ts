import type { NextConfig } from "next";
import { normaliseSupabaseUrl } from "./src/lib/supabase/env";

const supabaseUrl = normaliseSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : undefined;

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  // The previous caching model (ISR + route segment config) is used deliberately:
  // public pages are statically generated and revalidated, account areas are dynamic.
  cacheComponents: false,
  poweredByHeader: false,
  // The logo printed on Excel and Word downloads is read from disk.
  // So do the fonts, signatures and logos drawn on certificates.
  outputFileTracingIncludes: {
    "/admin/downloads/file": ["./public/brand/conference-logo-navy.png"],
    "/certificates/[serial]/pdf": ["./src/lib/certificates/assets/**/*"],
    "/certificates/[serial]/svg": ["./src/lib/certificates/assets/**/*"],
    "/certificates/fonts.css": ["./src/lib/certificates/assets/**/*"],
    "/portal/certificates/card": ["./src/lib/certificates/assets/**/*", "./public/brand/conference-mark-*.png", "./public/universities/**/*"],
  },
  // PDFKit reads its own font metrics from disk.
  serverExternalPackages: ["pdfkit", "svg-to-pdfkit", "fontkit"],
  // Import only the parts of these libraries each page uses.
  experimental: {
    optimizePackageImports: ["motion", "motion/react", "lucide-react"],
    // Keep pages someone has just visited in the browser for 30 seconds, so
    // going back and forth between My Hub pages is instant. Saving anything
    // (a server action that revalidates) clears this straight away.
    staleTimes: { dynamic: 30, static: 300 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // 90 keeps the homepage cathedral photo crisp; 75 is the default for everything else.
    qualities: [75, 90],
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  // Pages folded into the simpler site keep working for anyone with an old link.
  async redirects() {
    return [
      { source: "/research/:path*", destination: "/programme", permanent: false },
      { source: "/research", destination: "/programme", permanent: false },
      { source: "/opportunities/:path*", destination: "/about", permanent: false },
      { source: "/opportunities", destination: "/about", permanent: false },
      { source: "/archive/:path*", destination: "/about", permanent: false },
      { source: "/committee", destination: "/admin", permanent: false },
      { source: "/register", destination: "/signup", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The booklet's pages sit under a folder named for that version of the
      // booklet, so they never change and browsers can keep them for good.
      { source: "/booklet/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default nextConfig;
