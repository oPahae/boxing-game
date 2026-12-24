/// Adresse du serveur (site + API + WebSocket).
/// Peut être remplacée : flutter run --dart-define=BASE_URL=https://exemple.com
const String kBaseUrl = String.fromEnvironment(
  'BASE_URL',
  defaultValue: 'https://boxing.pahae.online',
);
