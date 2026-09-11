import { StatusBadge } from '@/components/ui/StatusBadge';
import { roleLabels, type OrganizationRole } from '@/lib/types';

export function RoleBadge({ role }: { role: OrganizationRole }) {
  return <StatusBadge label={roleLabels[role]} tone={role === 'member' ? 'neutral' : 'primary'} />;
}
