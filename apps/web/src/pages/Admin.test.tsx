import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api';
import { Field } from '../components/Field';
import { AdminDenied, AdminGate, resolveAdminAccess } from './Admin';
import { validatePyqForm } from './AdminPyqDesk';
import { batchTitle } from './admin/ReviewQueue';

const page = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter initialEntries={['/admin']}>{node}</MemoryRouter>);
const idle = { isPending: false, isError: false };

describe('resolveAdminAccess', () => {
  it('treats a signed-out visitor as anonymous without waiting for any request', () => {
    expect(resolveAdminAccess(false, { isPending: true, isError: false })).toEqual({ kind: 'anonymous' });
  });
  it('waits while the session is being checked', () => { expect(resolveAdminAccess(true, { ...idle, isPending: true }).kind).toBe('checking'); });
  it('sends a rejected token to sign-in and other failures to a retry', () => {
    expect(resolveAdminAccess(true, { ...idle, isError: true, error: new ApiError('no', undefined, 401) }).kind).toBe('anonymous');
    expect(resolveAdminAccess(true, { ...idle, isError: true, error: new ApiError('boom', undefined, 500) }).kind).toBe('error');
  });
  it('grants the administrator-level roles only, until the other staff roles are given their own sections', () => {
    expect(resolveAdminAccess(true, { ...idle, data: { role: 'STUDENT' } }).kind).toBe('student');
    expect(resolveAdminAccess(true, { ...idle, data: { role: 'ADMIN' } }).kind).toBe('granted');
    expect(resolveAdminAccess(true, { ...idle, data: { role: 'SUPER_ADMIN' } }).kind).toBe('granted');
    for (const role of ['EDITOR', 'REVIEWER', 'ANALYST']) expect(resolveAdminAccess(true, { ...idle, data: { role } }).kind, role).toBe('student');
  });
});

describe('AdminGate', () => {
  it('never builds the admin shell (which owns every admin query) for anonymous or student users', () => {
    const shell = vi.fn(() => <p>SHELL</p>);
    for (const kind of ['anonymous', 'student', 'error', 'checking'] as const) page(<AdminGate access={{ kind }} shell={shell} />);
    expect(shell).not.toHaveBeenCalled();
    expect(page(<AdminGate access={{ kind: 'granted' }} shell={shell} />)).toContain('SHELL');
    expect(shell).toHaveBeenCalledTimes(1);
  });
});

describe('AdminDenied', () => {
  it('has an h1, an explanation and a sign-in link for anonymous users', () => {
    const html = page(<AdminDenied kind="anonymous" />);
    expect(html).toMatch(/<h1[^>]*>Sign in to continue<\/h1>/);
    expect(html).toContain('role="alert"');
    expect(html).toContain('href="/login?next=%2Fadmin"');
    expect(html).toContain('Back to home');
  });
  it('offers only Back to home to a student', () => {
    const html = page(<AdminDenied kind="student" />);
    expect(html).toMatch(/<h1[^>]*>Editors only<\/h1>/);
    expect(html).not.toContain('/login');
    expect(html).toContain('href="/"');
  });
});

describe('Field', () => {
  it('links label, hint and error to the control', () => {
    const html = renderToStaticMarkup(<Field label="Year" hint="Four digits" error="Enter a year"><input required className="x" /></Field>);
    const id = /<input[^>]*\sid="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`for="${id}"`);
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(`aria-describedby="${id}-hint ${id}-error"`);
    expect(html).toContain('(required)');
  });
  it('does not mark a valid field invalid', () => {
    expect(renderToStaticMarkup(<Field label="Year"><input /></Field>)).not.toContain('aria-invalid');
  });
});

describe('validatePyqForm', () => {
  const ok = { examinationId: 'e', year: '2023', paperName: 'GS I', questionNumber: '', questionEn: 'Q?', questionHi: '', originalLanguage: 'EN', format: 'SINGLE_CORRECT', explanationEn: '', explanationHi: '', sourceDocument: '', structuredData: '', options: 'A|One\nB|Two', correctLabel: 'A', marks: '', wordLimit: '' };
  it('accepts a complete form', () => { expect(validatePyqForm(ok)).toEqual({}); });
  it('explains each problem in words', () => {
    const errors = validatePyqForm({ ...ok, examinationId: '', year: '23', paperName: '', questionEn: '', structuredData: '{bad', options: 'A|Only', correctLabel: 'Z' });
    expect(Object.keys(errors).sort()).toEqual(['examinationId', 'options', 'paperName', 'questionEn', 'structuredData', 'year']);
    expect(validatePyqForm({ ...ok, correctLabel: 'Z' }).correctLabel).toMatch(/option labels/);
  });
});

describe('batchTitle', () => {
  const base = { id: '3f2a9c1e-aaaa-bbbb-cccc-ddddeeeeffff', createdAt: '2026-12-01T10:00:00Z' };
  it('prefers the file name', () => { expect(batchTitle({ ...base, fileName: 'hindu.json' })).toBe('hindu.json'); });
  it('falls back to who imported it and when', () => { expect(batchTitle({ ...base, fileName: null, createdBy: { name: 'Asha' } })).toBe('Import by Asha on 1 Dec 2026'); });
  it('falls back to the id prefix without inventing a name', () => { expect(batchTitle({ ...base, fileName: null })).toBe('Untitled import (3f2a9c1e)'); });
});
