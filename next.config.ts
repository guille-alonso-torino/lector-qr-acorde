import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite sólo se usa en desarrollo local (sin DATABASE_URL); no se empaqueta.
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
