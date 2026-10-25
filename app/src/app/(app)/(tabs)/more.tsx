import { router, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Ionicons } from '@expo/vector-icons';
import { RoleBadge } from '@/components/RoleBadge';
import { Button } from '@/components/ui/Button';
import { ListRow, ListSeparator } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { useAuth, useMembership } from '@/providers/AuthProvider';
import { colors, radius, spacing, typography } from '@/theme';

interface MenuItem {
  title: string;
  subtitle?: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  href: Href;
}

const sections: { title: string; items: MenuItem[] }[] = [
  {
    title: 'Master data',
    items: [
      { title: 'Customers', icon: 'people-outline', href: '/customers' },
      { title: 'Suppliers', icon: 'storefront-outline', href: '/suppliers' },
      { title: 'Products & services', icon: 'pricetags-outline', href: '/products' },
      { title: 'Expense categories', icon: 'folder-outline', href: '/expense-categories' },
    ],
  },
  {
    title: 'Organization',
    items: [
      {
        title: 'Organization settings',
        subtitle: 'Company details, payment info, defaults',
        icon: 'business-outline',
        href: '/settings',
      },
      { title: 'Team', subtitle: 'Members and invites', icon: 'person-add-outline', href: '/team' },
    ],
  },
];

export default function MoreScreen() {
  const { account, signOut } = useAuth();
  const { organization, role } = useMembership();

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <Text style={typography.title}>More</Text>
      </View>

      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <View style={styles.group}>
            {section.items.map((item, index) => (
              <View key={item.title}>
                {index > 0 ? <ListSeparator /> : null}
                <ListRow
                  title={item.title}
                  subtitle={item.subtitle}
                  icon={item.icon}
                  onPress={() => router.push(item.href)}
                />
              </View>
            ))}
          </View>
        </View>
      ))}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={[styles.group, styles.account]}>
          <View style={styles.accountText}>
            <Text style={styles.accountName}>{account?.profile.fullName || 'Your account'}</Text>
            <Text style={typography.caption}>{account?.profile.email}</Text>
            <Text style={typography.caption}>{organization.name}</Text>
          </View>
          <RoleBadge role={role} />
        </View>
      </View>

      <Button title="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.md,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginLeft: spacing.xs,
  },
  group: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  accountText: {
    flex: 1,
    gap: 2,
  },
  accountName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
});
