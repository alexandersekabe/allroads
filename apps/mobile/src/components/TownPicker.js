import React, { useEffect, useState } from 'react';
import { Keyboard, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { allRoadsAPI } from '../api';
import { colors, shared } from '../theme';

// Text input with a dropdown of matching towns (cities) as you type.
export default function TownPicker({ value, onChangeText, onSelect, placeholder, country = 'ZA', style }) {
  const [options, setOptions] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setOptions([]);
      return;
    }
    const q = value.trim();
    if (q.length === 1) return;
    const t = setTimeout(() => {
      allRoadsAPI.searchAreas(q, country, 'city', 50).then(setOptions).catch(() => setOptions([]));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [value, open, country]);

  return (
    <View style={style}>
      <TextInput
        style={[shared.input, options.length > 0 && { marginBottom: 0 }]}
        placeholder={placeholder}
        value={value}
        onFocus={() => setOpen(true)}
        onChangeText={(v) => { setOpen(true); onChangeText(v); }}
        autoCorrect={false}
      />
      {options.length > 0 && (
        <ScrollView
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 220, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 8, marginBottom: 14, marginTop: 2 }}
        >
          {options.map((o) => (
            <TouchableOpacity
              key={o.id}
              style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: '#EDF2F7' }}
              onPress={() => { setOpen(false); setOptions([]); Keyboard.dismiss(); onSelect(o); }}
            >
              <Text style={shared.boldText}>{o.name}</Text>
              {!!o.parent_name && <Text style={shared.subText}>{o.parent_name}</Text>}
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
