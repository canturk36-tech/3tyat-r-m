import React, { useState } from "react";
import { View, Text, TextInput, Button, StyleSheet, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function DateScreen() {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [result, setResult] = useState({ list: [], total: 0 });

  const calc = async () => {
    try {
      const raw = await AsyncStorage.getItem("portfoy");
      const list = raw ? JSON.parse(raw) : [];

      if (!start || !end) {
        Alert.alert("Tarih eksik", "Başlangıç ve bitiş tarihi girin (GG/AA/YYYY)");
        return;
      }

      const s = new Date(start.split("/").reverse().join("-"));
      const e = new Date(end.split("/").reverse().join("-"));

      const filtered = list.filter((i) => {
        if (!i.date) return false;
        const d = new Date(i.date.split("/").reverse().join("-"));
        return d >= s && d <= e;
      });

      const total = filtered.reduce((sum, p) => sum + (p.sell - p.buy) * p.lot, 0);
      setResult({ list: filtered, total });
    } catch (e) {
      console.log(e);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.subtitle}>📅 Tarih Aralığı</Text>
      <TextInput
        style={styles.input}
        placeholder="Başlangıç (GG/AA/YYYY)"
        value={start}
        onChangeText={setStart}
      />
      <TextInput
        style={styles.input}
        placeholder="Bitiş (GG/AA/YYYY)"
        value={end}
        onChangeText={setEnd}
      />
      <Button title="Hesapla" onPress={calc} />
      <View>
        {result.list.map((item) => {
          const profit = (item.sell - item.buy) * item.lot;
          return (
            <Text key={item.id}>
              {item.name} - {item.date} → {profit.toFixed(2)} ₺
            </Text>
          );
        })}
      </View>
      <Text style={styles.total}>Toplam: {result.total.toFixed(2)} ₺</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#f3f6fb" },
  subtitle: { fontSize: 18, fontWeight: "700", marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 8,
    marginBottom: 8,
    borderRadius: 6,
    backgroundColor: "#fff",
  },
  total: { marginTop: 12, fontWeight: "700", fontSize: 16 },
});
