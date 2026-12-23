import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: false,
  },
  output: "standalone",
  async headers() {
    return [
      {
        // The chart sandbox runs in an opaque origin (iframe sandbox without
        // allow-same-origin), so its fetch() and module-script requests to this host
        // are cross-origin. These are public static files, so allow any origin.
        source: "/sandbox/:path*",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
      {
        // Versioned library folders (vendor/<package>@<version>/) never change.
        source: "/sandbox/vendor/:lib([^/]+@[^/]+)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
