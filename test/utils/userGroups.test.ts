import { describe, expect, it } from 'vitest';
import { displayedUserGroups, isAdministrator } from '@/utils/userGroups';

describe('userGroups', () => {
  it('recognizes an administrator by the administrator group', () => {
    expect(isAdministrator(['eventOrganizer', 'administrator'])).toBe(true);
    expect(isAdministrator(['eventOrganizer'])).toBe(false);
    expect(isAdministrator([])).toBe(false);
  });

  it('shows an administrator as that alone, although the backend lists every group for them', () => {
    expect(displayedUserGroups(['eventOrganizer', 'administrator'])).toEqual(['administrator']);
    expect(displayedUserGroups(['eventOrganizer'])).toEqual(['eventOrganizer']);
    expect(displayedUserGroups([])).toEqual([]);
  });
});
