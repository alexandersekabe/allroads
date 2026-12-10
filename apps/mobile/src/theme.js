import { StyleSheet } from 'react-native';

export const colors = {
  bg: '#F3F6FB',
  card: '#FFF',
  border: '#DCE5F1',
  text: '#132945',
  muted: '#60738B',
  primary: '#1754A3',
  accent: '#F59E0B',
  accentDark: '#B45309',
  success: '#10B981',
  danger: '#EF4444',
};

export const shared = StyleSheet.create({
  content: { padding: 20 },
  center: { alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
  screenHeader: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '700', color: '#4A5568', marginBottom: 6 },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    borderRadius: 8, padding: 12, fontSize: 14, marginBottom: 14,
  },
  card: {
    backgroundColor: colors.card, padding: 14, borderRadius: 10, marginBottom: 10,
    borderWidth: 1, borderColor: '#EDF2F7',
  },
  primaryButton: { backgroundColor: colors.primary, padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 6 },
  buttonText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  link: { marginTop: 16, alignItems: 'center' },
  linkText: { color: '#4A5568', fontWeight: '600' },
  boldText: { fontWeight: '700', color: '#2D3748' },
  subText: { fontSize: 12, color: colors.muted, marginTop: 2 },
  errorText: { color: colors.danger, marginBottom: 10 },
});
