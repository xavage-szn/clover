/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Lets instrumentation.ts start the market simulation when the server boots.
    instrumentationHook: true,
  },
};

export default nextConfig;
