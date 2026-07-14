/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  // Puppeteer & docxtemplater ship with dynamic requires; opt them out of tracing.
  serverExternalPackages: ["puppeteer", "docxtemplater", "pizzip", "mammoth"],
};

export default nextConfig;
