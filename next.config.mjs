export default {
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  async headers() {
    return [
      { source:"/:path*", headers:[
        {key:"X-Content-Type-Options",value:"nosniff"},
        {key:"X-Frame-Options",value:"DENY"},
        {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      ]},
      { source:"/admin/:path*", headers:[{key:"X-Robots-Tag",value:"noindex, nofollow"}]},
      { source:"/login", headers:[{key:"X-Robots-Tag",value:"noindex, nofollow"}]},
    ];
  },
};
