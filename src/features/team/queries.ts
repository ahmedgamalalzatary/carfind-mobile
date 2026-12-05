export const teamKeys = {
  all: ['admin', 'users'] as const,
  page: (page: number, search: string) => ['admin', 'users', 'page', page, search] as const,
  member: (id: string) => ['admin', 'users', 'member', id] as const,
  dataFiles: (id: string) => ['admin', 'users', 'data-files', id] as const,
};
