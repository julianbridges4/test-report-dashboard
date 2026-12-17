import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { testKey, type TestStatus, type Totals } from '@trd/shared';
import { JUnitParseError } from './errors.js';
import type { ParsedReport, ParsedSuite, ParsedTestCase } from './types.js';

/** Elements that may repeat and must always be read as arrays. */
const REPEATED_ELEMENTS = new Set(['testsuite', 'testcase', 'failure', 'error', 'skipped']);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  // Only elements: <testsuite skipped="1"> has an attribute named like an element.
  isArray: (name, _path, _isLeaf, isAttribute) => !isAttribute && REPEATED_ELEMENTS.has(name),
  // Entity expansion keeps fast-xml-parser's default limits (no "billion laughs").
});

type XmlNode = Record<string, unknown>;

/**
 * Parses one JUnit XML document into a normalized report.
 * Pure: no I/O. Throws JUnitParseError (MALFORMED_XML or NOT_JUNIT).
 */
export function parseJUnit(xml: string): ParsedReport {
  const text = xml.startsWith('\uFEFF') ? xml.slice(1) : xml;
  const root = parseRoot(text);

  let suiteNodes: XmlNode[];
  if (root.name === 'testsuites') suiteNodes = children(root.node, 'testsuite');
  else if (root.name === 'testsuite') suiteNodes = [root.node];
  else {
    throw new JUnitParseError(
      'NOT_JUNIT',
      `not a JUnit report: root element is <${root.name}>, expected <testsuites> or <testsuite>`,
    );
  }

  const suites = suiteNodes.flatMap((node) => flattenSuite(node, null));
  const timestamps = suites.flatMap((s) => (s.timestamp ? [s.timestamp.getTime()] : []));

  return {
    ...sumTotals(suites),
    durationMs: suites.reduce((sum, s) => sum + s.durationMs, 0),
    sourceTimestamp: timestamps.length > 0 ? new Date(Math.min(...timestamps)) : null,
    suites,
  };
}

type XmlValidationError = { code: string; msg: string; line: number };

/**
 * The validator's message with its line number. One case is rewritten: when
 * the file ends with several tags still open, fast-xml-parser reports its
 * internal tag list (`Invalid '["a", "b"]' found.`) and always says line 1, so
 * we name the tags instead and leave the misleading line number out.
 */
export function describeXmlError({ code, msg, line }: XmlValidationError): string {
  const unclosed = code === 'InvalidXml' ? /^Invalid '(\[.*\])' found\.$/s.exec(msg) : null;
  if (unclosed?.[1]) {
    try {
      const tags: unknown = JSON.parse(unclosed[1]);
      if (Array.isArray(tags) && tags.length > 0 && tags.every((t) => typeof t === 'string')) {
        return `Unclosed tags ${tags.map((t) => `'${t}'`).join(', ')}: the file ends before they are closed.`;
      }
    } catch {
      // not the tag list we expect: fall through to the original message
    }
  }
  return `${msg} (line ${line})`;
}

function parseRoot(text: string): { name: string; node: XmlNode } {
  const validation = XMLValidator.validate(text);
  if (validation !== true) {
    throw new JUnitParseError('MALFORMED_XML', `not well-formed XML: ${describeXmlError(validation.err)}`);
  }

  let doc: XmlNode;
  try {
    doc = parser.parse(text) as XmlNode;
  } catch (err) {
    // e.g. entity expansion limits exceeded
    const reason = err instanceof Error ? err.message : String(err);
    throw new JUnitParseError('MALFORMED_XML', `not well-formed XML: ${reason}`);
  }

  const strayText = doc['#text'];
  const elementNames = Object.keys(doc).filter((key) => !/^[?!#]/.test(key));
  const first = elementNames[0];
  const firstValue = first === undefined ? undefined : doc[first];
  const repeatedRoot = Array.isArray(firstValue) && firstValue.length !== 1;
  if (
    first === undefined ||
    elementNames.length > 1 ||
    repeatedRoot ||
    (typeof strayText === 'string' && strayText.trim() !== '')
  ) {
    throw new JUnitParseError(
      'MALFORMED_XML',
      'not well-formed XML: expected exactly one root element',
    );
  }

  return { name: first, node: Array.isArray(firstValue) ? asNode(firstValue[0]) : asNode(firstValue) };
}

/**
 * Flattens nested suites depth-first. A suite is emitted when it has its own
 * test cases or has no child suites, so pure wrapper suites disappear.
 */
function flattenSuite(node: XmlNode, parentName: string | null): ParsedSuite[] {
  const ownName = nonEmpty(attr(node, 'name')) ?? '(unnamed suite)';
  const name = parentName === null ? ownName : `${parentName} / ${ownName}`;
  const childSuites = children(node, 'testsuite');
  const caseNodes = children(node, 'testcase');
  const isLeaf = childSuites.length === 0;

  const result: ParsedSuite[] = [];
  if (caseNodes.length > 0 || isLeaf) {
    const testCases = caseNodes.map((c) => parseTestCase(c, name));
    const casesDurationMs = testCases.reduce((sum, t) => sum + t.durationMs, 0);
    result.push({
      name,
      ...sumTotals(testCases.map(totalsOf)),
      // A parent suite's `time` includes its children, so only leaves use it.
      durationMs: (isLeaf ? secondsToMs(attr(node, 'time')) : null) ?? casesDurationMs,
      timestamp: parseTimestamp(attr(node, 'timestamp')),
      hostname: nonEmpty(attr(node, 'hostname')),
      testCases,
    });
  }
  for (const child of childSuites) result.push(...flattenSuite(child, name));
  return result;
}

function parseTestCase(node: XmlNode, suiteName: string): ParsedTestCase {
  const name = nonEmpty(attr(node, 'name')) === null ? '(unnamed test)' : attr(node, 'name')!;
  const classname = nonEmpty(attr(node, 'classname')) === null ? suiteName : attr(node, 'classname')!;

  const error = children(node, 'error')[0];
  const failure = children(node, 'failure')[0];
  const status: TestStatus = error
    ? 'error'
    : failure
      ? 'failed'
      : children(node, 'skipped').length > 0
        ? 'skipped'
        : 'passed';
  const problem = error ?? failure;

  return {
    name,
    classname,
    testKey: testKey(classname, name),
    status,
    durationMs: secondsToMs(attr(node, 'time')) ?? 0,
    failureMessage: problem ? nonEmpty(attr(problem, 'message')) : null,
    failureType: problem ? nonEmpty(attr(problem, 'type')) : null,
    failureDetails: problem ? nonEmpty(textOf(problem)) : null,
  };
}

// ---------- helpers ----------

function asNode(value: unknown): XmlNode {
  if (typeof value === 'string') return { '#text': value };
  if (typeof value === 'object' && value !== null) return value as XmlNode;
  return {};
}

function children(node: XmlNode, tag: string): XmlNode[] {
  const value = node[tag];
  if (value === undefined) return [];
  return Array.isArray(value) ? value.map(asNode) : [asNode(value)];
}

function attr(node: XmlNode, name: string): string | undefined {
  const value = node[name];
  return typeof value === 'string' ? value : undefined;
}

function textOf(node: XmlNode): string | undefined {
  return attr(node, '#text');
}

/** Trimmed value, or null when missing or blank. */
function nonEmpty(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** JUnit `time` (decimal seconds) to integer ms; null when missing, invalid or negative. */
function secondsToMs(value: string | undefined): number | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return Math.round(seconds * 1000);
}

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?/;
const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/i;

/** ISO-8601 timestamp; a missing zone is read as UTC. Null when missing or invalid. */
function parseTimestamp(value: string | undefined): Date | null {
  const trimmed = value?.trim();
  if (!trimmed || !ISO_DATE_TIME.test(trimmed)) return null;
  const date = new Date(HAS_ZONE.test(trimmed) ? trimmed : `${trimmed}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function totalsOf(testCase: ParsedTestCase): Totals {
  return {
    tests: 1,
    passed: testCase.status === 'passed' ? 1 : 0,
    failed: testCase.status === 'failed' ? 1 : 0,
    errors: testCase.status === 'error' ? 1 : 0,
    skipped: testCase.status === 'skipped' ? 1 : 0,
  };
}

function sumTotals(items: Totals[]): Totals {
  const total: Totals = { tests: 0, passed: 0, failed: 0, errors: 0, skipped: 0 };
  for (const item of items) {
    total.tests += item.tests;
    total.passed += item.passed;
    total.failed += item.failed;
    total.errors += item.errors;
    total.skipped += item.skipped;
  }
  return total;
}
