import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/**
 * Renders the document HTML to a PDF and opens the share sheet (mail,
 * messages, save to files…). Returns false when sharing isn't available.
 */
export async function shareDocumentPdf(html: string, title: string): Promise<boolean> {
  const { uri } = await Print.printToFileAsync({ html });

  if (!(await Sharing.isAvailableAsync())) {
    return false;
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: title,
  });
  return true;
}
