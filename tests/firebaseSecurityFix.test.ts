import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { UserProfile } from '../src/models/insurance';

const mockGetDocs = vi.fn();
const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockWhere = vi.fn((field: string, op: string, value: any) => ({ field, op, value }));
const mockQuery = vi.fn((col: any, ...constraints: any[]) => ({ col, constraints }));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<any>('firebase/firestore');
  return {
    ...actual,
    collection: vi.fn((_db: any, name: string) => ({ name })),
    doc: vi.fn((_db: any, col: string, id: string) => ({ col, id })),
    where: (...args: any[]) => mockWhere(args[0], args[1], args[2]),
    query: (...args: any[]) => mockQuery(args[0], ...args.slice(1)),
    getDocs: (...args: any[]) => mockGetDocs(...args),
    getDoc: (...args: any[]) => mockGetDoc(...args),
    setDoc: (...args: any[]) => mockSetDoc(...args),
    updateDoc: (...args: any[]) => mockUpdateDoc(...args),
  };
});

vi.mock('firebase/auth', async () => {
  const actual = await vi.importActual<any>('firebase/auth');
  return {
    ...actual,
    createUserWithEmailAndPassword: vi.fn(async (_auth: any, email: string) => ({
      user: { uid: `uid_${email}`, email, displayName: '' }
    })),
    updateProfile: vi.fn(async () => {}),
    onAuthStateChanged: vi.fn(() => () => {})
  };
});

import { StudentsRepo, PoliciesRepo, ClaimsRepo, QuotesRepo } from '../src/repositories/firestoreRepo';
import {
  fetchScopedStudents,
  fetchScopedPolicies,
  fetchScopedClaims,
  fetchScopedQuotes
} from '../src/services/scopedDataService';
import { authService } from '../src/services/authService';

describe('Firebase Security & Scoped Query Regression Checks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDocs.mockResolvedValue({ empty: true, docs: [] });
    mockGetDoc.mockResolvedValue({ exists: () => false, data: () => null });
    mockSetDoc.mockResolvedValue(undefined);
  });

  it('scopes guardian queries by guardianId instead of unfiltered collection scans', async () => {
    const guardian: UserProfile = {
      id: 'uid_guard_abc',
      uid: 'uid_guard_abc',
      email: 'parent@example.com',
      displayName: 'Parent User',
      role: 'guardian',
      accountStatus: 'APPROVED',
      createdAt: '',
      updatedAt: ''
    };

    await fetchScopedStudents(guardian, 'guardian');
    await fetchScopedPolicies(guardian, 'guardian');
    await fetchScopedClaims(guardian, 'guardian');
    await fetchScopedQuotes(guardian, 'guardian');

    expect(mockWhere).toHaveBeenCalledWith('guardianId', '==', 'uid_guard_abc');
  });

  it('scopes university registrar queries by universityId', async () => {
    const registrar: UserProfile = {
      id: 'uid_reg_bits',
      uid: 'uid_reg_bits',
      email: 'registrar.bits@edushield.demo',
      displayName: 'BITS Registrar',
      role: 'university',
      universityId: 'univ_bits',
      accountStatus: 'APPROVED',
      createdAt: '',
      updatedAt: ''
    };

    await fetchScopedStudents(registrar, 'university');
    await fetchScopedPolicies(registrar, 'university');
    await fetchScopedClaims(registrar, 'university');
    await fetchScopedQuotes(registrar, 'university');

    expect(mockWhere).toHaveBeenCalledWith('universityId', '==', 'univ_bits');
  });

  it('surfaces Firestore permission-denied errors on repository writes instead of silently succeeding', async () => {
    mockSetDoc.mockRejectedValueOnce({ code: 'permission-denied', message: 'Missing or insufficient permissions' });

    await expect(
      StudentsRepo.create({
        id: 'stud_perm_test',
        guardianId: 'uid_guard_abc',
        guardianName: 'Parent',
        fullName: 'Test Student',
        dateOfBirth: '2006-01-01',
        gender: 'OTHER',
        universityId: 'univ_iitd',
        universityName: 'IIT Delhi',
        courseName: 'B.Tech',
        degreeType: 'UNDERGRADUATE',
        currentAcademicYear: 1,
        totalCourseDurationYears: 4,
        studentIdNumber: '2026CS01',
        annualTuitionFee: 200000,
        otherEligibleExpenses: 50000,
        createdAt: '',
        updatedAt: ''
      })
    ).rejects.toThrow(/Permission denied saving record to students/);
  });

  it('surfaces Firestore permission-denied errors during student registration', async () => {
    mockSetDoc.mockRejectedValueOnce({ code: 'permission-denied', message: 'Missing or insufficient permissions' });

    await expect(
      authService.register('newstudent@example.com', 'Password123', 'New Student', 'student', {
        universityId: 'univ_iitd',
        phoneNumber: 'Roll: 2026CS01'
      })
    ).rejects.toThrow(/Registration failed: Cloud Firestore denied permission/);
  });

  it('ensures firestore.rules uses safe .get() lookups on request.auth.token and never raw .role/.universityId', () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rulesText = fs.readFileSync(rulesPath, 'utf8');

    expect(rulesText).not.toMatch(/request\.auth\.token\.role\b/);
    expect(rulesText).not.toMatch(/request\.auth\.token\.universityId\b/);
    expect(rulesText).not.toMatch(/request\.auth\.token\.email\b/);
    expect(rulesText).toContain("request.auth.token.get('role'");
    expect(rulesText).toContain("request.auth.token.get('universityId'");
    expect(rulesText).toContain("request.auth.token.get('email'");
  });

  it('ensures non-admin getUserProfile does not run unfiltered collection queries on /users', async () => {
    const profile = await authService.getUserProfile('uid_new_123', 'applicant@example.com');
    expect(profile.accountStatus).toBe('PENDING');
    expect(profile.role).toBeNull();
    // Must not call getDocs on users collection for non-admin
    expect(mockGetDocs).not.toHaveBeenCalled();
  });
});
