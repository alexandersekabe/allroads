import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { colors } from '../theme';
import { useSession } from '../session';

const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

// Round profile picture; `editable` lets the signed-in user pick a new photo from their library.
export default function Avatar({ user, size = 72, editable = false }) {
  const { authed, updateUser } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = async () => {
    setError('');
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (res.canceled) return;
      setBusy(true);
      const small = await manipulateAsync(res.assets[0].uri, [{ resize: { width: 256, height: 256 } }], { compress: 0.7, format: SaveFormat.JPEG, base64: true });
      const { photo_url } = await authed('PUT', '/profile/photo', { photo: `data:image/jpeg;base64,${small.base64}` });
      await updateUser({ photo_url });
    } catch (e) { setError(e?.message || 'Could not save the photo.'); }
    setBusy(false);
  };

  const dim = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[styles.circle, dim]}>
        {user?.photo_url
          ? <Image source={{ uri: user.photo_url }} style={dim} />
          : <Text style={[styles.initials, { fontSize: size / 2.6 }]}>{initials(user?.full_name)}</Text>}
      </View>
      {editable && (
        <TouchableOpacity onPress={pick} disabled={busy} style={{ marginTop: 6 }}>
          <Text style={styles.edit}>{busy ? 'Saving…' : user?.photo_url ? 'Change photo' : 'Add photo'}</Text>
        </TouchableOpacity>
      )}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.accent, overflow: 'hidden' },
  initials: { color: '#FFF', fontWeight: '800' },
  edit: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  error: { color: colors.danger, fontSize: 12, marginTop: 4 },
});
