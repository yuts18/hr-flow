export const HR_MANAGEMENT_ROLES = ['ADMIN', 'HR_MANAGER'];
export const RECRUITMENT_ROLES = ['ADMIN', 'HR_MANAGER', 'RECRUITER'];
export const TEAM_VIEW_ROLES = ['ADMIN', 'HR_MANAGER', 'RECRUITER', 'DEPARTMENT_MANAGER'];
export const HR_SETTINGS_ROLES = ['ADMIN', 'HR_MANAGER'];

export const isHrManager = (role) => HR_MANAGEMENT_ROLES.includes(role);
export const canRecruit = (role) => RECRUITMENT_ROLES.includes(role);
export const canViewTeam = (role) => TEAM_VIEW_ROLES.includes(role);
