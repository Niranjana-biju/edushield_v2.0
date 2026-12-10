import {
  ClaimsRepo,
  PoliciesRepo,
  QuotesRepo,
  Repository,
  StudentsRepo
} from '../repositories/firestoreRepo';
import {
  EducationClaim,
  EducationPolicy,
  Quote,
  Student,
  UserProfile,
  UserRole
} from '../models/insurance';

const DEMO_REGISTRAR_UNIV_MAP: Record<string, string> = {
  'university@edushield.demo': 'univ_iitd',
  'registrar.iitd@edushield.demo': 'univ_iitd',
  'registrar.bits@edushield.demo': 'univ_bits',
  'registrar.nitt@edushield.demo': 'univ_nitt',
  'registrar.du@edushield.demo': 'univ_du',
  'registrar.reva@edushield.demo': 'univ_reva'
};

export function resolveUniversityId(user: UserProfile | null | undefined): string {
  if (!user) return '';
  if (user.universityId) return user.universityId;
  const email = (user.email || '').toLowerCase().trim();
  return DEMO_REGISTRAR_UNIV_MAP[email] || '';
}

function mergeById<T extends { id: string }>(...lists: (T | null | undefined)[][]): T[] {
  const map = new Map<string, T>();
  for (const list of lists) {
    for (const item of list) {
      if (item && item.id) {
        map.set(item.id, item);
      }
    }
  }
  return Array.from(map.values());
}

async function queryFieldOrAll<T extends { id: string }>(
  repo: Repository<T>,
  field: string,
  value: string
): Promise<T[]> {
  if (!value) return [];
  if (typeof (repo as any).queryByField === 'function') {
    return (repo as any).queryByField(field, value);
  }
  return repo.getAll();
}

async function getByIdSafe<T extends { id: string }>(
  repo: Repository<T>,
  id: string
): Promise<T[]> {
  if (!id || typeof (repo as any).getById !== 'function') return [];
  const doc = await repo.getById(id);
  return doc ? [doc] : [];
}

export async function fetchScopedStudents(
  user: UserProfile | null,
  role: UserRole | null
): Promise<Student[]> {
  if (!user || !role) return [];
  if (role === 'admin' || role === 'claims_officer') {
    return StudentsRepo.getAll();
  }
  if (typeof (StudentsRepo as any).queryByField !== 'function') {
    return StudentsRepo.getAll();
  }
  if (role === 'university') {
    const univId = resolveUniversityId(user);
    return queryFieldOrAll(StudentsRepo, 'universityId', univId);
  }
  if (role === 'student') {
    const [byUid, byUserId, byEmail, demoDoc] = await Promise.all([
      getByIdSafe(StudentsRepo, user.id),
      queryFieldOrAll(StudentsRepo, 'userId', user.id),
      user.email ? queryFieldOrAll(StudentsRepo, 'email', user.email) : Promise.resolve([]),
      user.email === 'student@edushield.demo'
        ? getByIdSafe(StudentsRepo, 'stud_aarav_1')
        : Promise.resolve([])
    ]);
    return mergeById(byUid, byUserId, byEmail, demoDoc);
  }
  // Guardian
  const [byGuardian, byDemoGuardian] = await Promise.all([
    queryFieldOrAll(StudentsRepo, 'guardianId', user.id),
    user.email === 'guardian@edushield.demo'
      ? queryFieldOrAll(StudentsRepo, 'guardianId', 'usr_guardian_1')
      : Promise.resolve([])
  ]);
  return mergeById(byGuardian, byDemoGuardian);
}

export async function fetchScopedPolicies(
  user: UserProfile | null,
  role: UserRole | null
): Promise<EducationPolicy[]> {
  if (!user || !role) return [];
  if (role === 'admin' || role === 'claims_officer') {
    return PoliciesRepo.getAll();
  }
  if (typeof (PoliciesRepo as any).queryByField !== 'function') {
    return PoliciesRepo.getAll();
  }
  if (role === 'university') {
    const univId = resolveUniversityId(user);
    return queryFieldOrAll(PoliciesRepo, 'universityId', univId);
  }
  if (role === 'student') {
    const [byStudentId, byStudentUserId, demoPol] = await Promise.all([
      queryFieldOrAll(PoliciesRepo, 'studentId', user.id),
      queryFieldOrAll(PoliciesRepo, 'studentUserId', user.id),
      user.email === 'student@edushield.demo'
        ? getByIdSafe(PoliciesRepo, 'pol_active_aarav')
        : Promise.resolve([])
    ]);
    return mergeById(byStudentId, byStudentUserId, demoPol);
  }
  // Guardian
  const [byGuardian, byDemoGuardian] = await Promise.all([
    queryFieldOrAll(PoliciesRepo, 'guardianId', user.id),
    user.email === 'guardian@edushield.demo'
      ? queryFieldOrAll(PoliciesRepo, 'guardianId', 'usr_guardian_1')
      : Promise.resolve([])
  ]);
  return mergeById(byGuardian, byDemoGuardian);
}

export async function fetchScopedClaims(
  user: UserProfile | null,
  role: UserRole | null
): Promise<EducationClaim[]> {
  if (!user || !role) return [];
  if (role === 'admin' || role === 'claims_officer') {
    return ClaimsRepo.getAll();
  }
  if (typeof (ClaimsRepo as any).queryByField !== 'function') {
    return ClaimsRepo.getAll();
  }
  if (role === 'university') {
    const univId = resolveUniversityId(user);
    return queryFieldOrAll(ClaimsRepo, 'universityId', univId);
  }
  if (role === 'student') {
    const [byStudentId, byStudentUserId, demoClaim] = await Promise.all([
      queryFieldOrAll(ClaimsRepo, 'studentId', user.id),
      queryFieldOrAll(ClaimsRepo, 'studentUserId', user.id),
      user.email === 'student@edushield.demo'
        ? getByIdSafe(ClaimsRepo, 'clm_active_1')
        : Promise.resolve([])
    ]);
    return mergeById(byStudentId, byStudentUserId, demoClaim);
  }
  // Guardian
  const [byGuardian, byDemoGuardian] = await Promise.all([
    queryFieldOrAll(ClaimsRepo, 'guardianId', user.id),
    user.email === 'guardian@edushield.demo'
      ? queryFieldOrAll(ClaimsRepo, 'guardianId', 'usr_guardian_1')
      : Promise.resolve([])
  ]);
  return mergeById(byGuardian, byDemoGuardian);
}

export async function fetchScopedQuotes(
  user: UserProfile | null,
  role: UserRole | null
): Promise<Quote[]> {
  if (!user || !role) return [];
  if (role === 'admin' || role === 'claims_officer') {
    return QuotesRepo.getAll();
  }
  if (typeof (QuotesRepo as any).queryByField !== 'function') {
    return QuotesRepo.getAll();
  }
  if (role === 'university') {
    const univId = resolveUniversityId(user);
    return queryFieldOrAll(QuotesRepo, 'universityId', univId);
  }
  if (role === 'guardian') {
    const [byGuardian, byDemoGuardian] = await Promise.all([
      queryFieldOrAll(QuotesRepo, 'guardianId', user.id),
      user.email === 'guardian@edushield.demo'
        ? queryFieldOrAll(QuotesRepo, 'guardianId', 'usr_guardian_1')
        : Promise.resolve([])
    ]);
    return mergeById(byGuardian, byDemoGuardian);
  }
  return [];
}
