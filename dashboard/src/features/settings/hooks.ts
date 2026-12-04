import { useMutation } from '@tanstack/react-query';

import { collectExport, deleteAccount } from '@/features/settings/api';

export function useExportData() {
  return useMutation({ mutationFn: collectExport });
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: deleteAccount });
}
