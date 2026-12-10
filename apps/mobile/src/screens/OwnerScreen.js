import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Share, Switch, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { EXPENSE_CATEGORIES as CATEGORIES, EXPENSE_CATEGORY_LABELS as CAT, currentTaxYear, money } from '@allroads/shared';
import { colors, shared } from '../theme';
import { useSession } from '../session';
import { Segmented, VEHICLES } from './DriverScreen';
import RegisterVehicle from '../components/RegisterVehicle';

const errMsg = (e) => e.message || 'Something went wrong.';
const today = () => new Date().toISOString().slice(0, 10);
const taxYearNow = () => currentTaxYear();

function Stat({ label, value, hl }) {
  return (
    <View style={[shared.card, styles.stat, hl && { borderColor: colors.primary, backgroundColor: '#FFF8EB' }]}>
      <Text style={shared.subText}>{label}</Text>
      <Text style={styles.statVal}>{value}</Text>
    </View>
  );
}

function AddVehicle({ onAdded }) {
  const { authed } = useSession();
  const [f, setF] = useState({ vehicle_type: 'taxi', make: '', license_plate: '', capacity: '4', driver_email: '' });
  const [error, setError] = useState('');
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const submit = async () => {
    setError('');
    try {
      await authed('POST', '/owner/vehicles', { ...f, capacity: Number(f.capacity) || 4, driver_email: f.driver_email.trim() || undefined });
      setF({ ...f, make: '', license_plate: '', driver_email: '' });
      onAdded();
    } catch (e) { setError(errMsg(e)); }
  };
  return (
    <>
      <Segmented options={VEHICLES} value={f.vehicle_type} onChange={set('vehicle_type')} />
      <Text style={shared.label}>Make / model</Text>
      <TextInput style={shared.input} value={f.make} onChangeText={set('make')} />
      <Text style={shared.label}>License plate</Text>
      <TextInput style={shared.input} value={f.license_plate} onChangeText={set('license_plate')} autoCapitalize="characters" />
      <Text style={shared.label}>Seats</Text>
      <TextInput style={shared.input} value={f.capacity} onChangeText={set('capacity')} keyboardType="number-pad" />
      <Text style={shared.label}>Driver email (blank = you drive it)</Text>
      <TextInput style={shared.input} value={f.driver_email} onChangeText={set('driver_email')} keyboardType="email-address" autoCapitalize="none" />
      {!!error && <Text style={shared.errorText}>{error}</Text>}
      <TouchableOpacity style={shared.primaryButton} onPress={submit}><Text style={shared.buttonText}>Add vehicle</Text></TouchableOpacity>
    </>
  );
}

function AddExpense({ vehicles, onAdded }) {
  const { authed } = useSession();
  const [f, setF] = useState({ vehicle_id: '', category: 'fuel', amount: '', incurred_on: today(), description: '', tax_deductible: true });
  const [error, setError] = useState('');
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const submit = async () => {
    setError('');
    try {
      await authed('POST', '/owner/expenses', { ...f, vehicle_id: f.vehicle_id || undefined, amount: Number(f.amount) });
      setF({ ...f, amount: '', description: '' });
      onAdded();
    } catch (e) { setError(errMsg(e)); }
  };
  return (
    <>
      <Text style={shared.label}>Vehicle</Text>
      <Segmented options={[['', 'General'], ...vehicles.map((v) => [v.id, v.license_plate])]} value={f.vehicle_id} onChange={set('vehicle_id')} />
      <Text style={shared.label}>Category</Text>
      <Segmented options={CATEGORIES} value={f.category} onChange={set('category')} />
      <Text style={shared.label}>Amount (R)</Text>
      <TextInput style={shared.input} value={f.amount} onChangeText={set('amount')} keyboardType="decimal-pad" />
      <Text style={shared.label}>Date (YYYY-MM-DD)</Text>
      <TextInput style={shared.input} value={f.incurred_on} onChangeText={set('incurred_on')} />
      <Text style={shared.label}>Description</Text>
      <TextInput style={shared.input} value={f.description} onChangeText={set('description')} placeholder="e.g. Engine service, slip 4471" />
      <View style={styles.switchRow}>
        <Text style={[shared.subText, { flex: 1 }]}>Business expense (claimable). Turn off for personal costs.</Text>
        <Switch value={f.tax_deductible} onValueChange={set('tax_deductible')} trackColor={{ true: colors.primary }} />
      </View>
      {!!error && <Text style={shared.errorText}>{error}</Text>}
      <TouchableOpacity style={shared.primaryButton} onPress={submit}><Text style={shared.buttonText}>Add expense</Text></TouchableOpacity>
    </>
  );
}

export default function OwnerScreen({ goHome }) {
  const { authed } = useSession();
  const [state, setState] = useState('loading');
  const [year, setYear] = useState(taxYearNow());
  const [summary, setSummary] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, v, e] = await Promise.all([
        authed('GET', `/owner/summary?year=${year}`),
        authed('GET', '/owner/vehicles'),
        authed('GET', `/owner/expenses?year=${year}`),
      ]);
      setSummary(s); setVehicles(v); setExpenses(e); setError(''); setState('ready');
    } catch (e) {
      if (e.status === 403) setState('enroll');
      else { setError(errMsg(e)); setState('error'); }
    }
  }, [authed, year]);

  useEffect(() => { load(); }, [load]);

  const remove = (id) => Alert.alert('Delete this expense?', '', [
    { text: 'Keep', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => authed('DELETE', `/owner/expenses/${id}`).then(load).catch((e) => setError(errMsg(e))) },
  ]);

  // Saves the CSV as a file and opens the share sheet (email, WhatsApp, Drive...).
  const exportCsv = async () => {
    try {
      const csv = await authed('GET', `/owner/export.csv?year=${year}`);
      const file = new File(Paths.cache, `myroad-${year}-${year + 1}.csv`);
      file.create({ overwrite: true });
      file.write(csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Send to your accountant', UTI: 'public.comma-separated-values-text' });
      } else {
        await Share.share({ message: csv });
      }
    } catch (e) { setError(e.message || 'Could not export the CSV.'); }
  };

  if (state === 'loading') return <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;

  const t = summary?.totals;
  const years = [taxYearNow(), taxYearNow() - 1, taxYearNow() - 2];

  return (
    <ScrollView contentContainerStyle={shared.content} keyboardShouldPersistTaps="handled">
      <Text style={shared.screenHeader}>Fleet & tax</Text>
      {!!error && <Text style={shared.errorText}>{error}</Text>}

      {state === 'enroll' && (
        <>
          <Text style={shared.subText}>
            Track what your vehicles earn from MyRoad trips, log your costs and see your profit for the tax year, with an export for your accountant.
          </Text>
          <RegisterVehicle kind="owner" onDone={load} />
        </>
      )}

      {state === 'ready' && (
        <>
          <Segmented options={years.map((y) => [y, `${y}/${String(y + 1).slice(2)}`])} value={year} onChange={setYear} />
          <Stat label="Income (MyRoad trips)" value={money(t.income)} />
          <Stat label="Total expenses" value={money(t.expenses)} />
          <Stat label="Claimable expenses" value={money(t.deductible)} />
          <Stat label="Taxable profit (income − claimable)" value={money(t.taxable_profit)} hl />

          {summary.missing_categories.length > 0 && (
            <View style={[shared.card, { backgroundColor: '#FFF8EB', borderColor: '#FCD9A1' }]}>
              <Text style={shared.boldText}>Possible missed deductions</Text>
              <Text style={shared.subText}>
                Nothing logged this tax year for: {summary.missing_categories.map((c) => CAT[c]).join(', ')}. Every business cost you record lowers your taxable profit.
              </Text>
            </View>
          )}

          <Text style={styles.h2}>Vehicles</Text>
          {summary.vehicles.length === 0 && <Text style={shared.subText}>No vehicles yet. Add one below.</Text>}
          {summary.vehicles.map((v) => (
            <View key={v.id} style={shared.card}>
              <Text style={shared.boldText}>{v.license_plate}{v.make ? ` · ${v.make}` : ''}</Text>
              <Text style={shared.subText}>Driver: {v.driver_name || '—'} · {v.trips} trips · {v.passengers} passengers</Text>
              <Text style={shared.subText}>Income {money(v.income)} · Expenses {money(v.expenses)}</Text>
              <Text style={[styles.profit, v.profit < 0 && { color: colors.danger }]}>Profit {money(v.profit)}</Text>
            </View>
          ))}
          {summary.unallocated.expenses > 0 && (
            <View style={shared.card}>
              <Text style={shared.boldText}>General (whole fleet)</Text>
              <Text style={shared.subText}>Expenses {money(summary.unallocated.expenses)}</Text>
            </View>
          )}
          <Text style={shared.subText}>
            Income counts only trips marked completed with the passengers carried (price × passengers). This is a record-keeping aid, not tax advice; confirm what is claimable with a registered tax practitioner.
          </Text>

          <TouchableOpacity style={[shared.primaryButton, { backgroundColor: colors.text }]} onPress={exportCsv}>
            <Text style={shared.buttonText}>Export CSV for accountant</Text>
          </TouchableOpacity>

          <Text style={styles.h2}>Add a vehicle</Text>
          <AddVehicle onAdded={load} />

          <Text style={styles.h2}>Log an expense</Text>
          <AddExpense vehicles={vehicles} onAdded={load} />

          <Text style={styles.h2}>Expense log</Text>
          {expenses.length === 0 && <Text style={shared.subText}>No expenses logged for this tax year.</Text>}
          {expenses.map((e) => (
            <View key={e.id} style={shared.card}>
              <Text style={shared.boldText}>{CAT[e.category]} · {money(e.amount)}{!e.tax_deductible ? ' (personal)' : ''}</Text>
              <Text style={shared.subText}>{e.incurred_on} · {e.license_plate || 'General'}{e.description ? ` · ${e.description}` : ''}</Text>
              <TouchableOpacity onPress={() => remove(e.id)}><Text style={styles.danger}>Delete</Text></TouchableOpacity>
            </View>
          ))}
        </>
      )}
      <TouchableOpacity style={shared.link} onPress={goHome}><Text style={shared.linkText}>Back to Home</Text></TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 22, marginBottom: 10 },
  stat: { marginBottom: 8 },
  statVal: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 2 },
  profit: { fontWeight: '800', color: colors.success, marginTop: 4 },
  danger: { color: colors.danger, fontWeight: '600', marginTop: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 10 },
});
