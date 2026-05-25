/** @type {import('next').NextConfig} */
const nextConfig = {
  // 允许跨域代理到后端
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:8765/api/:path*',
      },
    ];
  },
};

module.exports = nextConfig;
