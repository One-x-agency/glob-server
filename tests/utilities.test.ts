import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, parseCsv } from '../src/shared/utilities/csv.js';
import Parameter from '../src/shared/utilities/database-parameter.js';
import ServerError from '../src/shared/utilities/server-error.class.js';
import v from '../src/shared/helpers/validation-schema.js';

describe('toCsv', () => {
  it('writes a header row and values in column order', () => {
    assert.equal(toCsv([{ a: 1, b: 'x' }], ['b', 'a']), 'b,a\nx,1');
  });
  it('quotes values containing commas, quotes or newlines', () => {
    assert.equal(toCsv([{ a: 'x,y', b: 'say "hi"', c: 'l1\nl2' }], ['a', 'b', 'c']), 'a,b,c\n"x,y","say ""hi""","l1\nl2"');
  });
  it('writes empty cells for null/undefined and ISO strings for dates', () => {
    const d = new Date('2026-05-01T00:00:00.000Z');
    assert.equal(toCsv([{ a: null, b: undefined, c: d }], ['a', 'b', 'c']), 'a,b,c\n,,2026-05-01T00:00:00.000Z');
  });
});

describe('parseCsv', () => {
  it('keys rows by lower-cased, trimmed headers and trims values', () => {
    assert.deepEqual(parseCsv(' Name , Qty \nPen, 3 \n'), [{ name: 'Pen', qty: '3' }]);
  });
  it('handles quoted commas, escaped quotes, CRLF and a BOM', () => {
    const text = '﻿a,b\r\n"x,y","say ""hi"""\r\n';
    assert.deepEqual(parseCsv(text), [{ a: 'x,y', b: 'say "hi"' }]);
  });
  it('skips blank lines and fills missing cells with empty strings', () => {
    assert.deepEqual(parseCsv('a,b\n\n1\n'), [{ a: '1', b: '' }]);
  });
  it('round-trips data written by toCsv', () => {
    const rows = [{ id: '1', note: 'a, "b"' }, { id: '2', note: 'plain' }];
    assert.deepEqual(parseCsv(toCsv(rows, ['id', 'note'])), rows);
  });
});

describe('database Parameter', () => {
  it('returns 1-based placeholders in insertion order', () => {
    const p = new Parameter();
    assert.equal(p.i('a'), '$1');
    assert.equal(p.i(5), '$2');
    assert.deepEqual(p.values, ['a', 5]);
  });
  it('reuses the placeholder for a repeated tag', () => {
    const p = new Parameter();
    assert.equal(p.i('u1', 'user'), '$1');
    assert.equal(p.i('ignored', 'user'), '$1');
    assert.deepEqual(p.values, ['u1']);
  });
  it('stores dates as ISO strings and can be cleared', () => {
    const p = new Parameter();
    p.add(new Date('2026-01-01T00:00:00.000Z'));
    assert.deepEqual(p.values, ['2026-01-01T00:00:00.000Z']);
    p.clear();
    assert.deepEqual(p.values, []);
    assert.deepEqual(p.history, {});
  });
});

describe('ServerError', () => {
  it('reports a 400 with the message and details', () => {
    assert.deepEqual(new ServerError('Bad input', { f: 'x' }).info(), {
      httpStatusCode: 400,
      body: { code: 'error', message: 'Bad input', details: { f: 'x' } },
    });
  });
});

describe('validation schema', () => {
  it('trims and checks 10-digit phone numbers', () => {
    assert.equal(v.phoneNumber().parse(' 9876543210 '), '9876543210');
    assert.equal(v.phoneNumber().safeParse('12345').success, false);
  });
  it('coerces pagination with defaults and bounds', () => {
    assert.equal(v.pagination.offset().parse(undefined), 0);
    assert.equal(v.pagination.limit().parse(undefined), 30);
    assert.equal(v.pagination.limit().parse('50'), 50);
    assert.equal(v.pagination.limit().safeParse('101').success, false);
    assert.equal(v.pagination.offset().safeParse(-1).success, false);
  });
  it('allows only listed sort fields, each once', () => {
    const s = v.sort_orders('name', 'created_at');
    assert.equal(s.safeParse([{ field: 'name', order: 'asc' }]).success, true);
    assert.equal(s.safeParse([{ field: 'price', order: 'asc' }]).success, false);
    assert.equal(s.safeParse([{ field: 'name', order: 'asc' }, { field: 'name', order: 'desc' }]).success, false);
  });
  it('bounds latitude and longitude', () => {
    assert.equal(v.location().safeParse({ latitude: '23.02', longitude: '72.57' }).success, true);
    assert.equal(v.location().safeParse({ latitude: 91, longitude: 0 }).success, false);
    assert.equal(v.location().safeParse({ latitude: 0, longitude: -181 }).success, false);
  });
});
