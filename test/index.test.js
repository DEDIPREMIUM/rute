// test/index.test.js
import { jest, describe, beforeEach, afterEach, test, expect } from '@jest/globals';
import worker from '../src/index.js';

describe('Worker Proxy', () => {
  let mockFetch;

  beforeEach(() => {
    // Mock the global fetch
    mockFetch = jest.fn(() =>
      Promise.resolve(new Response('Mock response', {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      }))
    );
    global.fetch = mockFetch;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('GET /health returns 200 OK', async () => {
    const request = new Request('http://worker.dev/health');
    const env = {};
    const ctx = { waitUntil: jest.fn() };

    const response = await worker.fetch(request, env, ctx);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('OK');
  });

  test('GET /proxy missing url param returns 400', async () => {
    const request = new Request('http://worker.dev/proxy');
    const env = {};
    const ctx = { waitUntil: jest.fn() };

    const response = await worker.fetch(request, env, ctx);
    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Missing 'url' query parameter");
  });

  test('GET /proxy with invalid url returns 400', async () => {
    const request = new Request('http://worker.dev/proxy?url=invalid-url');
    const env = {};
    const ctx = { waitUntil: jest.fn() };

    const response = await worker.fetch(request, env, ctx);
    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Invalid URL format");
  });

  test('GET /proxy with valid url forwards request', async () => {
    const targetUrl = 'https://example.com/api';
    const request = new Request(`http://worker.dev/proxy?url=${encodeURIComponent(targetUrl)}`, {
      headers: { 'Custom-Header': 'value' },
    });
    const env = {};
    const ctx = { waitUntil: jest.fn() };

    const response = await worker.fetch(request, env, ctx);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const fetchUrl = mockFetch.mock.calls[0][0];
    const fetchOptions = mockFetch.mock.calls[0][1];

    expect(fetchUrl).toBe(targetUrl);
    expect(fetchOptions.method).toBe('GET');
    expect(fetchOptions.headers.get('Custom-Header')).toBe('value');
    expect(fetchOptions.headers.has('Host')).toBe(false);

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  test('POST /proxy forwards body', async () => {
    const targetUrl = 'https://example.com/submit';
    const body = JSON.stringify({ key: 'value' });
    const request = new Request(`http://worker.dev/proxy?url=${encodeURIComponent(targetUrl)}`, {
      method: 'POST',
      body: body,
      headers: { 'Content-Type': 'application/json' },
    });
    const env = {};
    const ctx = { waitUntil: jest.fn() };

    const response = await worker.fetch(request, env, ctx);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const fetchOptions = mockFetch.mock.calls[0][1];

    expect(fetchOptions.method).toBe('POST');
    expect(fetchOptions.body).toBeDefined();
  });

  test('OPTIONS request handles CORS preflight', async () => {
    const request = new Request('http://worker.dev/proxy', {
      method: 'OPTIONS',
    });
    const env = {};
    const ctx = { waitUntil: jest.fn() };

    const response = await worker.fetch(request, env, ctx);

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('GET');
  });
});
