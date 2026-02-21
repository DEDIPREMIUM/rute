// src/index.js

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Handle CORS preflight requests
    if (request.method === "OPTIONS") {
      return handleOptions(request);
    }

    if (path === "/proxy") {
      return handleProxy(request);
    }

    if (path === "/health") {
      return new Response("OK", { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  },
};

async function handleOptions(request) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
  return new Response(null, {
    headers: corsHeaders,
  });
}

async function handleProxy(request) {
  const url = new URL(request.url);
  const targetUrl = url.searchParams.get("url");

  if (!targetUrl) {
    return new Response("Missing 'url' query parameter", { status: 400 });
  }

  try {
    new URL(targetUrl); // Validate URL format
  } catch (e) {
    return new Response("Invalid URL format", { status: 400 });
  }

  // Create a new request based on the incoming request
  const newRequestInit = {
    method: request.method,
    headers: new Headers(request.headers),
    redirect: "follow",
  };

  // Only copy body if method is not GET or HEAD
  if (!["GET", "HEAD"].includes(request.method)) {
    newRequestInit.body = request.body;
  }

  // Remove problematic headers
  newRequestInit.headers.delete("Host");
  newRequestInit.headers.delete("Cf-Connecting-Ip");
  newRequestInit.headers.delete("Cf-Ipcountry");
  newRequestInit.headers.delete("Cf-Ray");
  newRequestInit.headers.delete("Cf-Visitor");

  // Set the User-Agent if not present (optional but good practice)
  if (!newRequestInit.headers.has("User-Agent")) {
    newRequestInit.headers.set("User-Agent", "Cloudflare-Worker-Proxy");
  }

  try {
    const response = await fetch(targetUrl, newRequestInit);

    // Create a new response based on the fetched response
    const newResponseHeaders = new Headers(response.headers);
    newResponseHeaders.set("Access-Control-Allow-Origin", "*"); // Ensure CORS for the response
    newResponseHeaders.delete("Content-Encoding");
    newResponseHeaders.delete("Content-Length");

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newResponseHeaders,
    });
  } catch (error) {
    return new Response(`Error fetching target URL: ${error.message}`, { status: 500 });
  }
}
