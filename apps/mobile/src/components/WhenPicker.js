import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { colors, shared } from '../theme';

const DAYS = 7;
const pad = (n) => String(n).padStart(2, '0');

function Chip({ label, active, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[shared.card, { marginRight: 8, paddingVertical: 8, paddingHorizontal: 12 }, active && { borderColor: colors.primary, backgroundColor: '#FFF5E0' }]}
    >
      <Text style={[shared.boldText, active && { color: colors.primary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// Day tabs + time-slot chips. Calls onChange(Date) once a slot is chosen, null otherwise.
export default function WhenPicker({ onChange }) {
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return d;
  }), []);
  const [dayIdx, setDayIdx] = useState(0);
  const [slot, setSlot] = useState(null);

  const slots = useMemo(() => {
    const now = new Date();
    const out = [];
    for (let h = 0; h < 24; h++) {
      for (const m of [0, 30]) {
        const d = new Date(days[dayIdx]);
        d.setHours(h, m);
        if (d > now) out.push(d);
      }
    }
    return out;
  }, [days, dayIdx]);

  const emit = (d) => { setSlot(d ? d.getTime() : null); onChange(d); };
  const pickDay = (i) => { setDayIdx(i); emit(null); };

  const dayLabel = (d, i) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }));

  return (
    <View style={{ marginBottom: 14 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {days.map((d, i) => <Chip key={i} label={dayLabel(d, i)} active={i === dayIdx} onPress={() => pickDay(i)} />)}
      </ScrollView>
      <Text style={[shared.label, { marginTop: 8 }]}>Time</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {slots.map((d) => (
          <Chip key={d.getTime()} label={`${pad(d.getHours())}:${pad(d.getMinutes())}`} active={slot === d.getTime()} onPress={() => emit(d)} />
        ))}
        {slots.length === 0 && <Text style={shared.subText}>No more slots today, pick another day.</Text>}
      </ScrollView>
    </View>
  );
}
