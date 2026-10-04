import { useMutation } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Banner } from '@/components/ui/Banner';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { getErrorMessage } from '@/lib/api';
import { useMembership } from '@/providers/AuthProvider';
import { colors, spacing } from '@/theme';
import { quotesApi } from './api';
import { buildDocumentHtml, type DocumentTemplateInput } from './documentTemplate';
import { invoiceTitle } from './InvoiceDetailScreen';
import { confirm } from './confirm';
import { useInvalidateSales, useInvoice, useQuote } from './hooks';
import { shareDocumentPdf } from './shareDocument';
import type { Invoice, Quote } from './types';

type Kind = 'quote' | 'invoice';

export function DocumentPreviewScreen({ kind, id }: { kind: Kind; id: string }) {
  const quote = useQuote(kind === 'quote' ? id : undefined);
  const invoice = useInvoice(kind === 'invoice' ? id : undefined);
  const query = kind === 'quote' ? quote : invoice;

  return (
    <>
      <Stack.Screen options={{ title: 'Preview' }} />
      {kind === 'quote' && quote.data ? (
        <QuotePreview quote={quote.data} />
      ) : kind === 'invoice' && invoice.data ? (
        <InvoicePreview invoice={invoice.data} />
      ) : query.isError ? (
        <View style={styles.padded}>
          <Banner message={getErrorMessage(query.error)} />
        </View>
      ) : (
        <ActivityIndicator style={{ marginTop: 48 }} />
      )}
    </>
  );
}

function QuotePreview({ quote }: { quote: Quote }) {
  const { organization } = useMembership();
  const invalidate = useInvalidateSales();

  const markSent = useMutation({
    mutationFn: () => quotesApi.setStatus(organization.id, quote.id, 'send'),
    onSuccess: () => invalidate(),
    onError: (error) => Alert.alert('Could not mark as sent', getErrorMessage(error)),
  });

  const input: DocumentTemplateInput = {
    kind: 'quote',
    number: quote.number,
    organization,
    customer: quote.customer,
    issueDate: quote.issueDate,
    secondDate: quote.validUntil,
    lines: quote.lines,
    subtotalMinor: quote.subtotalMinor,
    discountMinor: quote.discountMinor,
    totalMinor: quote.totalMinor,
    notes: quote.notes,
  };

  return (
    <Preview
      input={input}
      shareTitle={`Quote ${quote.number}`}
      afterShare={async () => {
        if (quote.status !== 'draft') return;
        const ok = await confirm(
          'Mark the quote as sent?',
          'Do this if you just sent the PDF to the customer.',
          'Mark as sent',
        );
        if (ok) markSent.mutate();
      }}
    />
  );
}

function InvoicePreview({ invoice }: { invoice: Invoice }) {
  const { organization } = useMembership();

  const input: DocumentTemplateInput = {
    kind: 'invoice',
    number: invoice.number,
    organization,
    customer: invoice.customer,
    issueDate: invoice.issueDate,
    secondDate: invoice.dueDate,
    lines: invoice.lines,
    subtotalMinor: invoice.subtotalMinor,
    discountMinor: invoice.discountMinor,
    totalMinor: invoice.totalMinor,
    amountPaidMinor: invoice.status === 'sent' ? invoice.amountPaidMinor : undefined,
    notes: invoice.notes,
    stamp: invoice.status === 'draft' ? 'DRAFT' : invoice.status === 'void' ? 'VOID' : null,
  };

  // Drafts have no invoice number yet, so they can be previewed but not shared.
  return (
    <Preview
      input={input}
      shareTitle={invoiceTitle(invoice)}
      canShare={invoice.status !== 'draft'}
    />
  );
}

function Preview({
  input,
  shareTitle,
  canShare = true,
  afterShare,
}: {
  input: DocumentTemplateInput;
  shareTitle: string;
  canShare?: boolean;
  afterShare?: () => Promise<void>;
}) {
  const html = buildDocumentHtml(input);
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    setSharing(true);
    try {
      const shared = await shareDocumentPdf(html, shareTitle);
      if (!shared) {
        Alert.alert('Sharing unavailable', "This device can't share files.");
        return;
      }
      await afterShare?.();
    } catch (error) {
      Alert.alert('Could not create the PDF', getErrorMessage(error));
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: canShare
            ? () =>
                sharing ? (
                  <ActivityIndicator />
                ) : (
                  <HeaderButton icon="share-outline" accessibilityLabel="Share PDF" onPress={share} />
                )
            : undefined,
        }}
      />
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        // The document is static; links and scripts aren't needed.
        javaScriptEnabled={false}
        setSupportMultipleWindows={false}
      />
    </>
  );
}

const styles = StyleSheet.create({
  webview: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  padded: {
    padding: spacing.xl,
  },
});
