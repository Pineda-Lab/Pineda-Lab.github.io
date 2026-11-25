import type { Locale } from "../i18n/utils";
import { resolveCourseAsset } from "./courseAssets";

export interface StaffMember {
  name: string;
  role: string;
  email?: string;
  photo?: string;
}

export interface ReadingEntry {
  label: string;
  url?: string;
}

export interface Topic {
  title: string;
  subtopics?: string[];
}

export interface CourseInfo {
  name: string;
  description: string;
  prerequisites?: string;
  classroomUrl?: string;
  syllabus: string;
  logistics?: { schedule?: string; location?: string };
  staff?: StaffMember[];
  topics?: Topic[];
  grading?: { component: string; percentage: number; description?: string }[];
  policies?: string[];
  readingsNote?: string;
  readings?: ReadingEntry[];
  project?: { title: string; description?: string };
}

// An info.yaml may start with `extends: <other-course-term-slug>` to reuse an
// earlier offering's content (same syllabus taught again) and only list what
// changed. Only course content is inherited — these fields belong to one
// specific offering and never carry over.
const TERM_SPECIFIC_FIELDS = ["classroomUrl", "logistics", "project"] as const;

type InfoFile = { extends?: string } & Record<Locale, Partial<CourseInfo>>;

// Each course-semester is a folder under src/data/courses/<courseTerm>/
// holding info.yaml and any real files (syllabus PDF, staff photos, etc.) —
// globbed rather than statically imported since the file set isn't known
// ahead of time.
const infoFiles = import.meta.glob<InfoFile>("../data/courses/*/info.yaml", { eager: true, import: "default" });

function readInfoFile(courseTerm: string): InfoFile {
  const entry = Object.entries(infoFiles).find(([path]) => path.endsWith(`/${courseTerm}/info.yaml`));
  if (!entry) throw new Error(`No info.yaml for course term "${courseTerm}"`);
  return entry[1];
}

export interface ResolvedCourse {
  info: CourseInfo;
  // Resolves a filename referenced by `field` (syllabus, staff photo) against
  // the folder that field's value actually came from, so an inherited syllabus
  // PDF is served from the offering that holds the file.
  resolveAsset: (field: keyof CourseInfo, filename: string) => string | null;
}

export function getCourse(courseTerm: string, locale: Locale): ResolvedCourse {
  const file = readInfoFile(courseTerm);
  const own = file[locale] ?? {};
  const ownAsset = (filename: string) => resolveCourseAsset(courseTerm, filename);

  if (!file.extends) {
    return { info: own as CourseInfo, resolveAsset: (_field, filename) => ownAsset(filename) };
  }

  const base = getCourse(file.extends, locale);
  const inherited: Partial<CourseInfo> = { ...base.info };
  for (const field of TERM_SPECIFIC_FIELDS) delete inherited[field];

  return {
    info: { ...inherited, ...own } as CourseInfo,
    resolveAsset: (field, filename) => (field in own ? ownAsset(filename) : base.resolveAsset(field, filename)),
  };
}
