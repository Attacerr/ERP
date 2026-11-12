import { Link, router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, type TextInputInstance, View } from 'react-native';
import { AuthHeader } from '@/components/AuthHeader';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { supabase } from '@/lib/supabase';
import { isEmail, MIN_PASSWORD_LENGTH } from '@/lib/validation';
import { useAuth } from '@/providers/AuthProvider';
import { colors, spacing, typography } from '@/theme';

interface FieldErrors {
  fullName?: string;
  email?: string;
  password?: string;
}

export default function SignUpScreen() {
  const { status } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    const nextErrors: FieldErrors = {};
    if (!fullName.trim()) nextErrors.fullName = 'Enter your name';
    if (!isEmail(email)) nextErrors.email = 'Enter a valid email address';
    if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters`;
    }
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // Read by the handle_new_user() trigger to fill in the profile.
      options: { data: { full_name: fullName.trim() } },
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    // With email confirmation enabled in Supabase there is no session until
    // the user clicks the link in their inbox.
    if (!data.session) {
      setAwaitingConfirmation(true);
    }
  };

  if (awaitingConfirmation) {
    return (
      <Screen contentStyle={styles.centered}>
        <Card>
          <Text style={typography.heading}>Check your inbox</Text>
          <Text style={styles.body}>
            We sent a confirmation link to <Text style={styles.bold}>{email.trim()}</Text>. Open it
            to activate your account, then sign in.
          </Text>
          <Button title="Go to sign in" onPress={() => router.replace('/sign-in')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <AuthHeader
        title="Create your account"
        subtitle="Set up your business or join your team in a couple of minutes."
      />

      {formError ? <Banner message={formError} /> : null}

      <TextField
        label="Full name"
        value={fullName}
        onChangeText={setFullName}
        error={errors.fullName}
        placeholder="Jane Doe"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        submitBehavior="submit"
      />
      <TextField
        ref={emailRef}
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        placeholder="you@company.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        submitBehavior="submit"
      />
      <TextField
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />

      <View style={styles.actions}>
        <Button
          title="Create account"
          onPress={submit}
          loading={submitting || status === 'loading'}
        />
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Already have an account? </Text>
        <Link href="/sign-in" replace style={styles.link}>
          Sign in
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    justifyContent: 'center',
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
    color: colors.textMuted,
  },
  bold: {
    fontWeight: '600',
    color: colors.text,
  },
  actions: {
    marginTop: spacing.sm,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.md,
  },
  footerText: {
    fontSize: 15,
    color: colors.textMuted,
  },
  link: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary,
  },
});
