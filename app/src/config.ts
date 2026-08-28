const apiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiUrl) {
  throw new Error(
    'Missing EXPO_PUBLIC_API_URL. Copy .env.example to .env.local and set the API URL.',
  );
}

export const config = {
  apiUrl,
} as const;
