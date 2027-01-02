import { describe, expect, it } from 'vitest';
import { withRecordVersion, editPrimaryContact } from './recordVersion';

describe('record version and client contact preservation', () => {
  it('does not submit a blind update against an older deployment', () => {
    expect(() => withRecordVersion({ name: 'edit' }, undefined)).toThrow();
    expect(withRecordVersion({ name: 'edit' }, 'a'.repeat(64))).toEqual({
      name: 'edit', expected_record_version: 'a'.repeat(64),
    });
  });
  it('keeps the secondary contact in the replacement list and preserves its flags', () => {
    const contacts = [{ id: 'second', send_email: false, cc_only: true }, { id: 'main', send_email: true }];
    expect(editPrimaryContact(contacts, 'main', { email: 'new@example.test' })).toEqual([
      { id: 'second', is_primary: false, send_email: false, cc_only: true },
      { id: 'main', is_primary: true, send_email: true, cc_only: undefined, email: 'new@example.test' },
    ]);
  });
});
