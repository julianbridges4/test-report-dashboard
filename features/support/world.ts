import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { World, setWorldConstructor, type IWorldOptions } from '@cucumber/cucumber';
import type { BrowserContext, Page } from '@playwright/test';
import { testEnv } from './env.js';

const fixturesDir = fileURLToPath(new URL('../fixtures/', import.meta.url));

export type ApiResponse = {
  status: number;
  headers: Headers;
  body: Buffer;
  /** Parsed body when it is JSON, else undefined. */
  json: unknown;
};

export function fixturePath(name: string): string {
  return `${fixturesDir}${name}`;
}

export function fixtureBytes(name: string): Buffer {
  return readFileSync(fixturePath(name));
}

/** Per-scenario state shared by all steps. */
export class TestWorld extends World {
  context?: BrowserContext;
  private currentPage?: Page;
  /** Run ids by label, for runs created by Given steps or uploads. */
  readonly runsByLabel = new Map<string, string>();
  /** Id of the run created by the last upload in the browser. */
  newRunId?: string;
  response?: ApiResponse;
  downloadedFile?: Buffer;

  constructor(options: IWorldOptions) {
    super(options);
  }

  get env() {
    return testEnv();
  }

  get page(): Page {
    if (!this.currentPage) throw new Error('This step needs a browser: tag the scenario or feature with @ui');
    return this.currentPage;
  }

  async openBrowser(): Promise<void> {
    this.context = await this.env.browser.newContext({ acceptDownloads: true, baseURL: this.env.webUrl });
    this.currentPage = await this.context.newPage();
  }

  async closeBrowser(): Promise<void> {
    await this.context?.close();
  }

  /** Id of a run created in this scenario, looked up by its label. */
  runId(label: string): string {
    const id = this.runsByLabel.get(label);
    if (!id) throw new Error(`No run with label "${label}" was created in this scenario`);
    return id;
  }

  /** Sends a request to the API and keeps the response for Then steps. */
  async request(path: string, init?: RequestInit): Promise<ApiResponse> {
    const res = await fetch(`${this.env.apiUrl}${path}`, init);
    const body = Buffer.from(await res.arrayBuffer());
    let json: unknown;
    if (res.headers.get('content-type')?.includes('application/json')) json = JSON.parse(body.toString('utf8'));
    this.response = { status: res.status, headers: res.headers, body, json };
    return this.response;
  }

  /** POSTs fixture files (and an optional label) as multipart form data. */
  async postFiles(path: string, files: string[], label?: string): Promise<ApiResponse> {
    const form = new FormData();
    if (label !== undefined) form.append('label', label);
    for (const name of files) form.append('files', new Blob([new Uint8Array(fixtureBytes(name))]), name);
    return this.request(path, { method: 'POST', body: form });
  }

  /** Uploads through the API as a setup step and remembers the run by label. */
  async seedRun(file: string, label?: string): Promise<string> {
    const res = await this.postFiles('/api/runs', [file], label);
    if (res.status !== 201) throw new Error(`Seeding ${file} failed: ${res.status} ${res.body.toString()}`);
    const id = (res.json as { id: string }).id;
    if (label) this.runsByLabel.set(label, id);
    // Distinct upload times keep "newest first" ordering unambiguous.
    await new Promise((resolve) => setTimeout(resolve, 5));
    return id;
  }

  /** The last API response as JSON. */
  get body(): Record<string, unknown> {
    if (!this.response) throw new Error('No API request was made');
    return this.response.json as Record<string, unknown>;
  }
}

setWorldConstructor(TestWorld);

/** Reads `a.b.c` from an object. */
export function getPath(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => (current as Record<string, unknown> | undefined)?.[key], value);
}
