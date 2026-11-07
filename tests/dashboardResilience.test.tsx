import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { DashboardPage } from '../src/pages/dashboard/DashboardPage';
import { sanitizeClaim } from '../src/repositories/firestoreRepo';
import { UserProfile, EducationClaim } from '../src/models/insurance';

// Mock ResizeObserver for Recharts in jsdom
global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

// Mock AuthContext
let currentMockUser: UserProfile | null = null;
let currentMockRole: string | null = null;

vi.mock('../src/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: currentMockUser,
    role: currentMockRole,
    loading: false
  })
}));

// Mock repositories to return test data including claims with missing or undefined properties
let mockClaims: any[] = [];
let mockPolicies: any[] = [];
let mockStudents: any[] = [];
let mockUniversities: any[] = [];
let mockAudits: any[] = [];

vi.mock('../src/repositories/firestoreRepo', async () => {
  const actual = await vi.importActual<any>('../src/repositories/firestoreRepo');
  return {
    ...actual,
    ClaimsRepo: {
      getAll: vi.fn(async () => mockClaims.map(c => actual.sanitizeClaim(c))),
      getById: vi.fn(async (id: string) => {
        const found = mockClaims.find(c => c.id === id);
        return found ? actual.sanitizeClaim(found) : null;
      })
    },
    PoliciesRepo: {
      getAll: vi.fn(async () => mockPolicies)
    },
    StudentsRepo: {
      getAll: vi.fn(async () => mockStudents)
    },
    UniversitiesRepo: {
      getAll: vi.fn(async () => mockUniversities)
    },
    AuditsRepo: {
      getAll: vi.fn(async () => mockAudits)
    },
    ProductsRepo: {
      getAll: vi.fn(async () => [])
    }
  };
});

describe('Dashboard Page Runtime Resilience & Multi-Role Verification', () => {
  beforeEach(() => {
    mockUniversities = [
      {
        id: 'univ_iitd',
        name: 'Indian Institute of Technology Delhi (IIT Delhi)',
        shortName: 'IIT Delhi',
        code: 'IITD',
        city: 'New Delhi',
        state: 'Delhi',
        portalAdminEmail: 'registrar.iitd@edushield.demo',
        status: 'ACTIVE',
        approvedProgrammes: ['B.Tech Computer Science'],
        bankDetails: {
          bankName: 'State Bank of India',
          accountNumber: '100099887711',
          ifscCode: 'SBIN0001077',
          accountHolderName: 'IIT Delhi Registrar Escrow'
        }
      }
    ];

    mockStudents = [
      {
        id: 'stud_aarav_1',
        guardianId: 'usr_guardian_1',
        guardianName: 'Rajesh Sharma',
        fullName: 'Aarav Sharma',
        gender: 'MALE',
        dateOfBirth: '2005-04-12',
        universityId: 'univ_iitd',
        universityName: 'Indian Institute of Technology Delhi (IIT Delhi)',
        courseName: 'B.Tech Computer Science',
        degreeType: 'UNDERGRADUATE',
        currentAcademicYear: 2,
        totalCourseDurationYears: 4,
        studentIdNumber: '2023CS10482',
        annualTuitionFee: 220000,
        otherEligibleExpenses: 60000,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      }
    ];

    mockPolicies = [
      {
        id: 'pol_active_aarav',
        policyNumber: 'EDU-2026-881924',
        quoteId: 'qte_1',
        guardianId: 'usr_guardian_1',
        guardianName: 'Rajesh Sharma',
        guardianEmail: 'guardian@edushield.demo',
        studentId: 'stud_aarav_1',
        studentName: 'Aarav Sharma',
        universityId: 'univ_iitd',
        universityName: 'Indian Institute of Technology Delhi (IIT Delhi)',
        planId: 'plan_1',
        planName: 'Comprehensive Shield',
        coverageAmount: 1200000,
        totalAnnualPremium: 28000,
        effectiveDate: '2026-01-01T00:00:00Z',
        expiryDate: '2027-01-01T00:00:00Z',
        renewalDueDate: '2026-12-01T00:00:00Z',
        waitingPeriodDays: 15,
        waitingPeriodEndsAt: '2026-01-16T00:00:00Z',
        status: 'ACTIVE',
        benefits: [],
        exclusions: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      }
    ];

    // Deliberately include incomplete claims with undefined claimType to test resilience
    mockClaims = [
      {
        id: 'clm_malformed_1',
        claimNumber: 'CLM-2026-000001',
        policyId: 'pol_active_aarav',
        policyNumber: 'EDU-2026-881924',
        guardianId: 'usr_guardian_1',
        guardianName: 'Rajesh Sharma',
        studentId: 'stud_aarav_1',
        studentName: 'Aarav Sharma',
        universityId: 'univ_iitd',
        universityName: 'Indian Institute of Technology Delhi (IIT Delhi)',
        // claimType is deliberately omitted / undefined!
        claimType: undefined,
        status: 'UNDER_REVIEW',
        requestedAmount: 220000,
        readinessScore: 75
      },
      {
        id: 'clm_null_type',
        claimNumber: 'CLM-2026-000002',
        policyId: 'pol_active_aarav',
        policyNumber: 'EDU-2026-881924',
        guardianId: 'usr_guardian_1',
        guardianName: 'Rajesh Sharma',
        studentId: 'stud_aarav_1',
        studentName: 'Aarav Sharma',
        universityId: 'univ_iitd',
        universityName: 'Indian Institute of Technology Delhi (IIT Delhi)',
        // claimType is explicitly null!
        claimType: null,
        status: 'SUBMITTED',
        requestedAmount: 150000,
        readinessScore: 60
      }
    ];

    mockAudits = [
      {
        id: 'aud_1',
        action: 'POLICY_ISSUED',
        entityType: 'POLICY',
        entityId: 'pol_active_aarav',
        performedByUserId: 'usr_admin_1',
        performedByUserName: 'Admin User',
        performedByUserRole: 'admin',
        details: 'Policy EDU-2026-881924 issued',
        timestamp: '2026-01-01T00:00:00Z'
      }
    ];
  });

  // TEST 1: sanitizeClaim utility unit test
  it('1. sanitizeClaim normalizes incomplete records and provides valid fallbacks', () => {
    const rawIncomplete = {
      id: 'clm_raw_test',
      requestedAmount: '120000',
      // claimType missing
    };

    const sanitized = sanitizeClaim(rawIncomplete);
    expect(sanitized.claimType).toBe('CRITICAL_ILLNESS');
    expect(sanitized.status).toBe('UNDER_REVIEW');
    expect(sanitized.requestedAmount).toBe(120000);
    expect(sanitized.studentName).toBe('Student');
    expect(sanitized.universityName).toBe('University');
    expect(Array.isArray(sanitized.documents)).toBe(true);
    expect(Array.isArray(sanitized.reviews)).toBe(true);
  });

  // TEST 2: Claims Officer Dashboard (Exact failure point from report: line 691)
  it('2. Claims Officer Dashboard renders successfully without throwing TypeError on malformed claims', async () => {
    currentMockRole = 'claims_officer';
    currentMockUser = {
      id: 'usr_officer_1',
      uid: 'usr_officer_1',
      email: 'officer@edushield.demo',
      displayName: 'Vikram Mehta',
      role: 'claims_officer',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    };

    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );

    // Should load Claims Adjudication Queue
    await waitFor(() => {
      expect(screen.getByText(/Claims Adjudication Queue/i)).toBeDefined();
    });

    // Both malformed claims must render safely without crashing
    expect(screen.getByText('CLM-2026-000001')).toBeDefined();
    expect(screen.getByText('CLM-2026-000002')).toBeDefined();
    expect(screen.getByText(/Active Adjudication Work Queue/i)).toBeDefined();
  });

  // TEST 3: Student Dashboard
  it('3. Student Dashboard renders properly without throwing on student claim replace calls', async () => {
    currentMockRole = 'student';
    currentMockUser = {
      id: 'stud_aarav_1',
      uid: 'stud_aarav_1',
      email: 'student@edushield.demo',
      displayName: 'Aarav Sharma',
      role: 'student',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    };

    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Student Academic Continuity Shield/i)).toBeDefined();
      expect(screen.getByText(/Hello, Aarav Sharma/i)).toBeDefined();
    });

    expect(screen.getByText('Degree Protection In-Force')).toBeDefined();
  });

  // TEST 4: University Registrar Dashboard
  it('4. University Registrar Dashboard renders fee ledger and verifications without crashing', async () => {
    currentMockRole = 'university';
    currentMockUser = {
      id: 'usr_univ_iitd',
      uid: 'usr_univ_iitd',
      email: 'registrar.iitd@edushield.demo',
      displayName: 'IIT Delhi Registrar',
      role: 'university',
      universityId: 'univ_iitd',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    };

    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/University Registrar Fee Portal/i)).toBeDefined();
    });

    expect(screen.getByText(/Pending Fee Verifications for Indian Institute of Technology Delhi/i)).toBeDefined();
    expect(screen.getByText('Verified Students')).toBeDefined();
  });

  // TEST 5: Administrator Dashboard
  it('5. Administrator Dashboard renders operations hub and charts without crashing', async () => {
    currentMockRole = 'admin';
    currentMockUser = {
      id: 'usr_admin_1',
      uid: 'usr_admin_1',
      email: 'admin@edushield.demo',
      displayName: 'Chief Risk Officer',
      role: 'admin',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    };

    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/EduShield Operations Hub/i)).toBeDefined();
    });

    expect(screen.getByText('Total Policies In-Force')).toBeDefined();
    expect(screen.getByText('Total Claims Filed')).toBeDefined();
    expect(screen.getByText('Partner Universities')).toBeDefined();
  });

  // TEST 6: Parent / Guardian Dashboard
  it('6. Parent/Guardian Dashboard renders ParentInsuranceExperience without errors', async () => {
    currentMockRole = 'guardian';
    currentMockUser = {
      id: 'usr_guardian_1',
      uid: 'usr_guardian_1',
      email: 'guardian@edushield.demo',
      displayName: 'Rajesh Sharma',
      role: 'guardian',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    };

    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Active Family Policies & Insured Children/i)).toBeDefined();
    });

    expect(screen.getAllByText('Aarav Sharma').length).toBeGreaterThan(0);
    expect(screen.getByText('EDU-2026-881924')).toBeDefined();
  });
});
