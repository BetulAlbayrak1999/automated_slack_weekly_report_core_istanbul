/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  // docxtemplater/pizzip ship with dynamic requires; opt them out of tracing.
  serverExternalPackages: ["docxtemplater", "pizzip"],
  // fs.readFile() calls in src/lib/docx.ts read these paths directly (not via
  // static import), so Next's output file tracing can't discover them on its
  // own — list them explicitly or the serverless bundle omits the template.
  outputFileTracingIncludes: {
    "/api/generate": ["./templates/**", "./template.docx"],
  },
};

export default nextConfig;
