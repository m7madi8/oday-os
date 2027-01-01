import { describe, expect, it } from 'vitest';
import {
  parseClientDetailId,
  parseProjectDetailId,
  pathForClient,
  pathForProject,
} from '../entityRoutes';
import { pageIdFromPath } from '../appRoutes';

describe('entityRoutes', () => {
  it('parses project and client detail paths', () => {
    expect(parseProjectDetailId('/projects/abc123')).toBe('abc123');
    expect(parseProjectDetailId('/projects')).toBeNull();
    expect(parseClientDetailId('/clients/xyz')).toBe('xyz');
    expect(pageIdFromPath('/projects/p1')).toBe('projects');
    expect(pageIdFromPath('/clients/c1')).toBe('clients');
  });

  it('builds encoded paths', () => {
    expect(pathForProject('a/b')).toBe('/projects/a%2Fb');
    expect(pathForClient('c1')).toBe('/clients/c1');
  });
});