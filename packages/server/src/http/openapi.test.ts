import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../test/app.js';

type OpenApiDoc = {
  openapi: string;
  info: { title: string };
  paths: Record<string, Record<string, { requestBody?: { content: Record<string, { schema: { properties: Record<string, unknown>; required?: string[] } }> }; parameters?: Array<{ name: string; in: string }>; responses: Record<string, unknown> }>>;
};

let t: TestApp;
let doc: OpenApiDoc;
beforeAll(async () => {
  t = await createTestApp();
  const res = await t.app.inject({ method: 'GET', url: '/api/openapi.json' });
  expect(res.statusCode).toBe(200);
  doc = res.json();
});
afterAll(() => t.close());

describe('GET /api/openapi.json', () => {
  it('is an OpenAPI 3.1 document', () => {
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.info.title).toBe('Test Report Dashboard API');
  });

  it('documents every API endpoint', () => {
    const operations = Object.entries(doc.paths).flatMap(([path, ops]) =>
      Object.keys(ops).map((method) => `${method.toUpperCase()} ${path}`),
    );
    expect(operations.sort()).toEqual([
      'GET /api/health',
      'GET /api/runs',
      'GET /api/runs/{runId}',
      'GET /api/runs/{runId}/raw',
      'GET /api/runs/{runId}/tests',
      'GET /api/tests/history',
      'POST /api/runs',
    ]);
  });

  it('describes the multipart upload body', () => {
    const body = doc.paths['/api/runs']?.post?.requestBody?.content['multipart/form-data']?.schema;
    expect(body?.required).toEqual(['files']);
    expect(Object.keys(body?.properties ?? {})).toEqual(['files', 'label']);
  });

  it('documents query and path parameters', () => {
    const params = doc.paths['/api/runs/{runId}/tests']?.get?.parameters?.map((p) => `${p.in}:${p.name}`);
    expect(params).toEqual(expect.arrayContaining(['path:runId', 'query:status', 'query:suiteId', 'query:q', 'query:limit', 'query:offset']));
  });

  it('documents error responses', () => {
    expect(Object.keys(doc.paths['/api/runs/{runId}']?.get?.responses ?? {})).toEqual(expect.arrayContaining(['200', '4XX']));
  });
});

describe('GET /api/docs', () => {
  it('serves the Swagger UI page', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/docs' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.body).toContain('swagger-ui');
  });

  it('serves the UI scripts the page loads', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/docs/static/swagger-initializer.js' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  it('shows the same document as /api/openapi.json', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/docs/json' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(doc);
  });
});
