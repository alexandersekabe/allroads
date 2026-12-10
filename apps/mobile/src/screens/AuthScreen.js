import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity } from 'react-native';
import { useSession } from '../session';
import { colors, shared } from '../theme';

export default function AuthScreen() {
  const { login, register } = useSession();
  const [isRegister, setIsRegister] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (v) => setForm({ ...form, [k]: v });

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      if (isRegister) await register({ ...form, email: form.email.trim(), country_iso2: 'ZA' });
      else await login(form.email.trim(), form.password);
    } catch (e) {
      setError(e.message || 'Could not reach the MyRoad server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={shared.content} keyboardShouldPersistTaps="handled">
        <Text style={shared.screenHeader}>{isRegister ? 'Create your account' : 'Welcome back'}</Text>

        {isRegister && (
          <>
            <Text style={shared.label}>Full name</Text>
            <TextInput style={shared.input} value={form.full_name} onChangeText={set('full_name')} textContentType="name" />
          </>
        )}
        <Text style={shared.label}>Email</Text>
        <TextInput
          style={shared.input}
          value={form.email}
          onChangeText={set('email')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        {isRegister && (
          <>
            <Text style={shared.label}>Phone (international format)</Text>
            <TextInput
              style={shared.input}
              value={form.phone}
              onChangeText={set('phone')}
              placeholder="+27821234567"
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
            />
          </>
        )}
        <Text style={shared.label}>Password{isRegister ? ' (8+ characters)' : ''}</Text>
        <TextInput
          style={shared.input}
          value={form.password}
          onChangeText={set('password')}
          secureTextEntry
          autoCapitalize="none"
          textContentType={isRegister ? 'newPassword' : 'password'}
        />

        {!!error && <Text style={shared.errorText}>{error}</Text>}
        <TouchableOpacity style={shared.primaryButton} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#FFF" /> : <Text style={shared.buttonText}>{isRegister ? 'Register' : 'Log in'}</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={shared.link} onPress={() => { setIsRegister(!isRegister); setError(''); }}>
          <Text style={[shared.linkText, { color: colors.primary }]}>
            {isRegister ? 'Already have an account? Log in' : 'New to MyRoad? Create an account'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
