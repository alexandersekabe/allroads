import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { allRoadsAPI } from '../api';
import { colors, shared } from '../theme';
import TownPicker from '../components/TownPicker';

export default function AreasScreen({ goHome }) {
  const [countries, setCountries] = useState([]);
  const [iso2, setIso2] = useState('ZA');
  const [trail, setTrail] = useState([]);
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const country = countries.find((c) => c.iso2 === iso2);
  const parent = trail[trail.length - 1];

  useEffect(() => {
    allRoadsAPI.getCountries().then(setCountries).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    setLoading(true);
    setError('');
    allRoadsAPI.getAreas(iso2, parent?.id)
      .then(setItems)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [iso2, parent]);

  const changeCountry = (v) => {
    setIso2(v);
    setTrail([]);
    setQuery('');
  };

  const pick = (a) => setTrail([...trail, a]);

  const list = items;

  const header = (
    <View>
      <Text style={shared.screenHeader}>Areas</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        {countries.map((c) => (
          <TouchableOpacity
            key={c.iso2}
            onPress={() => changeCountry(c.iso2)}
            style={[shared.card, { marginRight: 8, paddingVertical: 8 }, c.iso2 === iso2 && { borderColor: colors.primary }]}
          >
            <Text style={shared.boldText}>{c.flag_emoji} {c.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <TownPicker
        placeholder="Search towns…"
        value={query}
        onChangeText={setQuery}
        country={iso2}
        onSelect={(a) => { setQuery(''); setTrail([a]); }}
      />
      {country && (
        <Text style={[shared.subText, { marginBottom: 10 }]}>
          {country.currency_name} ({country.currency_code}, {country.currency_symbol}) · Dial {country.dial_code}
        </Text>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
        <TouchableOpacity disabled={!trail.length} onPress={() => setTrail([])}>
          <Text style={shared.linkText}>{country?.name || 'Country'}</Text>
        </TouchableOpacity>
        {trail.map((a, i) => (
          <TouchableOpacity key={a.id} disabled={i === trail.length - 1} onPress={() => setTrail(trail.slice(0, i + 1))}>
            <Text style={shared.linkText}>{' / '}{a.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {!!error && <Text style={shared.errorText}>{error}</Text>}
      {loading && <ActivityIndicator color={colors.primary} />}
    </View>
  );

  return (
    <FlatList
      contentContainerStyle={shared.content}
      data={list}
      keyExtractor={(a) => String(a.id)}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      ListFooterComponent={
        <TouchableOpacity style={shared.link} onPress={goHome}>
          <Text style={shared.linkText}>← Back</Text>
        </TouchableOpacity>
      }
      renderItem={({ item: a }) => (
        <TouchableOpacity style={shared.card} onPress={() => pick(a)}>
          <Text style={shared.boldText}>{a.name}</Text>
          <Text style={shared.subText}>{a.type}{a.parent_name ? ` · ${a.parent_name}` : ''}</Text>
          {a.lat != null && <Text style={shared.subText}>{Number(a.lat).toFixed(3)}, {Number(a.lng).toFixed(3)}</Text>}
        </TouchableOpacity>
      )}
    />
  );
}
