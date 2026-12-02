export const courseCategories = ["Professional Courses", "Mathematics", "Science"] as const;
export type CourseCategory = (typeof courseCategories)[number];
