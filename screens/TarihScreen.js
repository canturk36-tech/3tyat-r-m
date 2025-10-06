import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Alert,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker from "@react-native-community/datetimepicker";
import { format, parse } from "date-fns";
import { tr } from "date-fns/locale";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from '@react-navigation/native';

// --- Yardımcı Fonksiyonlar ---
const formatCurrency = (value) =>
  new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    minimumFractionDigits: 2,
  }).format(value);

const startOfDay = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const endOfDay = (date) => {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
};

// --- Ana Bileşen ---
export default function TarihScreen({ route }) {
  const navigation = useNavigation();
  const resolvedParams = route.params?.params || route.params || {};

  const [startDate, setStartDate] = useState(startOfDay(new Date()));
  const [endDate, setEndDate] = useState(startOfDay(new Date()));
  const [allTransactions, setAllTransactions] = useState([]);
  const [result, setResult] = useState({ list: [], total: 0 });
  const [showPicker, setShowPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState(null);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState([]); // Accordion için

  const filterSymbol = resolvedParams.symbol ? resolvedParams.symbol.toUpperCase() : null;

  useFocusEffect(
    useCallback(() => {
      loadTransactions();
    }, [filterSymbol])
  );

  const clearSymbolFilter = () => {
    navigation.navigate("Geçmiş", {
      screen: "Tarih",
      params: { symbol: null },
    });
  };

  useEffect(() => {
    if (isDataLoaded) {
      calc(startDate, endDate);
    }
  }, [startDate, endDate, allTransactions, isDataLoaded, filterSymbol]);

  const loadTransactions = async () => {
    setIsLoading(true);
    try {
      const raw = await AsyncStorage.getItem("portfoy");
      const list = raw ? JSON.parse(raw) : [];

      const normalizedList = list.map(item => ({
        ...item,
        symbol: item.symbol ? item.symbol.toUpperCase() : '',
        lot: Number(item.lot) || 0,
        buy: Number(item.buy) || 0,
        sell: Number(item.sell) || 0,
      }));

      setAllTransactions(normalizedList);
      setIsDataLoaded(true);
    } catch (e) {
      console.log("Portföy yükleme hatası:", e);
      Alert.alert("Hata", "Veriler yüklenirken bir sorun oluştu.");
      setIsDataLoaded(true);
    } finally {
      setIsLoading(false);
    }
  };

  const showDatepicker = (mode) => {
    setShowPicker(true);
    setPickerMode(mode);
  };

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);

    if (event.type === 'set' && selectedDate) {
      const newDate = startOfDay(selectedDate);

      let newStartDate = startDate;
      let newEndDate = endDate;

      if (pickerMode === 'start') {
        newStartDate = newDate;
        if (newDate.getTime() > endDate.getTime()) {
          newEndDate = newDate;
        }
      } else if (pickerMode === 'end') {
        newEndDate = newDate;
        if (newDate.getTime() < startDate.getTime()) {
          newStartDate = newDate;
        }
      }

      setStartDate(newStartDate);
      setEndDate(newEndDate);
    }
  };

  // --- FIFO Mantıklı K/Z Hesaplama ve Satış Detayları ---
  const calc = (s, e) => {
    if (s.getTime() > e.getTime()) {
      setResult({ list: [], total: 0 });
      return;
    }

    const filterEndDate = endOfDay(e);

    const filtered = allTransactions.filter((item) => {
      const symbolMatch = filterSymbol ? item.symbol === filterSymbol : true;
      if (!symbolMatch) return false;

      if (!item.date) return false;

      try {
        const parsedDate = parse(item.date, 'dd/MM/yyyy', new Date());
        const itemDate = startOfDay(parsedDate);
        if (isNaN(itemDate.getTime())) return false;

        return itemDate.getTime() >= s.getTime() && itemDate.getTime() <= filterEndDate.getTime();
      } catch (error) {
        return false;
      }
    });

    let totalProfitLoss = 0;
    const buyQueue = [];
    const detailedList = filtered.map(item => ({ ...item, saleDetails: [] }));

    filtered.sort((a, b) => {
      const dateA = a.date.split('/').reverse().join('');
      const dateB = b.date.split('/').reverse().join('');
      return dateA.localeCompare(dateB);
    });

    detailedList.forEach((item) => {
      if (item.buy > 0 && item.lot > 0) {
        buyQueue.push({ lot: item.lot, price: item.buy });
      }

      if (item.sell > 0 && item.lot > 0) {
        let remainingLot = item.lot;
        const saleDetails = [];

        while (remainingLot > 0 && buyQueue.length > 0) {
          const firstBuy = buyQueue[0];

          if (firstBuy.lot <= remainingLot) {
            const profit = (item.sell - firstBuy.price) * firstBuy.lot;
            totalProfitLoss += profit;
            saleDetails.push({ lot: firstBuy.lot, buyPrice: firstBuy.price, profit });
            remainingLot -= firstBuy.lot;
            buyQueue.shift();
          } else {
            const profit = (item.sell - firstBuy.price) * remainingLot;
            totalProfitLoss += profit;
            saleDetails.push({ lot: remainingLot, buyPrice: firstBuy.price, profit });
            firstBuy.lot -= remainingLot;
            remainingLot = 0;
          }
        }

        item.saleDetails = saleDetails;
      }
    });

    // Görselleme için ters sıralama
    detailedList.sort((a, b) => {
      const dateA = a.date.split('/').reverse().join('');
      const dateB = b.date.split('/').reverse().join('');
      return dateB.localeCompare(dateA);
    });

    setResult({
      list: detailedList,
      total: totalProfitLoss,
    });
  };

  const toggleExpand = (id) => {
    setExpandedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const renderItem = (item, index) => {
    const key = item.id || index.toString();
    const isSale = item.sell > 0;
    const price = isSale ? item.sell : item.buy;
    const lot = item.lot || 0;
    const value = price * lot;
    const isExpanded = expandedIds.includes(key);

    return (
      <View key={key} style={[styles.card, { borderLeftColor: isSale ? '#4CAF50' : '#3949ab' }]}>
        <TouchableOpacity onPress={() => isSale && toggleExpand(key)}>
          <View style={styles.cardHeader}>
            <Text style={styles.stockName}>{item.name} ({item.symbol})</Text>
            <Text style={styles.dateTextDetail}>Tarih: {item.date}</Text>
          </View>

          <View style={styles.cardContent}>
            <Text style={styles.detailLabel}>İşlem Türü:</Text>
            <Text style={[styles.detailValue, { color: isSale ? '#4CAF50' : '#007bff' }]}>
              {isSale ? "SATIM" : "ALIM"}
            </Text>
          </View>

          <View style={styles.cardContent}>
            <Text style={styles.detailLabel}>Lot ({item.lot}):</Text>
            <Text style={styles.detailValue}>
              {formatCurrency(price)} / Lot
            </Text>
          </View>

          <View style={styles.cardContent}>
            <Text style={styles.detailLabel}>{isSale ? "Toplam Gelir:" : "Toplam Maliyet:"}</Text>
            <Text style={[styles.detailValue, { fontWeight: '700', color: isSale ? 'green' : '#333' }]}>
              {formatCurrency(value)}
            </Text>
          </View>
        </TouchableOpacity>

        {isSale && isExpanded && item.saleDetails.length > 0 && (
          <View style={styles.saleDetailsContainer}>
            {item.saleDetails.map((detail, i) => (
              <View key={i} style={styles.saleDetailRow}>
                <Text style={styles.saleDetailText}>
                  {detail.lot} Lot × {formatCurrency(detail.buyPrice)} → {formatCurrency(detail.profit)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  const headerText = filterSymbol ? `${filterSymbol} İşlem Geçmişi` : "Tüm İşlemler";

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1a237e" />
        <Text style={styles.loadingText}>İşlem geçmişi yükleniyor...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.mainHeader}>
        <Text style={styles.totalHeader}>{headerText}</Text>

        {filterSymbol && (
          <TouchableOpacity onPress={clearSymbolFilter} style={styles.clearFilterButton}>
            <Ionicons name="close-circle-outline" size={24} color="#1a237e" />
            <Text style={styles.clearFilterText}>Filtreyi Kaldır</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.datePickerContainer}>
        <View style={styles.dateSelector}>
          <Text style={styles.dateLabel}>BAŞLANGIÇ:</Text>
          <TouchableOpacity onPress={() => showDatepicker('start')} style={styles.dateInput}>
            <Text style={styles.dateText}>{format(startDate, "dd MMMM yyyy", { locale: tr })}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.dateSelector}>
          <Text style={styles.dateLabel}>BİTİŞ:</Text>
          <TouchableOpacity onPress={() => showDatepicker('end')} style={styles.dateInput}>
            <Text style={styles.dateText}>{format(endDate, "dd MMMM yyyy", { locale: tr })}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {showPicker && (
        <DateTimePicker
          value={pickerMode === 'start' ? startDate : endDate}
          mode="date"
          display="default"
          onChange={handleDateChange}
          maximumDate={new Date()}
        />
      )}

      <Text style={[styles.total, { color: result.total >= 0 ? '#4CAF50' : '#FF5252' }]}>
        Gerçekleşen K/Z: {formatCurrency(result.total)}
      </Text>

      <ScrollView style={styles.listContainer}>
        {result.list.length > 0 ? (
          result.list.map((item, index) => renderItem({ ...item, id: item.id || index.toString() }))
        ) : (
          <View style={styles.emptyContainer}>
            <Ionicons name="alert-circle-outline" size={40} color="#ccc" />
            <Text style={styles.emptyText}>
              {filterSymbol ? `${filterSymbol} hissesine ait, seçilen tarihlerde` : "Seçilen tarihlerde"} işlem bulunamadı.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

// --- Stiller ---
const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#f3f6fb" },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#1a237e' },
  mainHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  totalHeader: { fontSize: 20, fontWeight: 'bold', color: '#1a237e' },
  clearFilterButton: { flexDirection: 'row', alignItems: 'center', padding: 5, borderRadius: 5, backgroundColor: '#e0e7ff' },
  clearFilterText: { marginLeft: 5, fontSize: 14, color: '#1a237e', fontWeight: 'bold' },
  datePickerContainer: { flexDirection: "row", justifyContent: "space-around", marginBottom: 20 },
  dateSelector: { alignItems: "center", width: '45%' },
  dateLabel: { marginBottom: 5, fontWeight: '500', fontSize: 13, color: '#1a237e' },
  dateInput: { backgroundColor: '#fff', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#ddd', alignItems: 'center', shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 1, elevation: 1 },
  dateText: { fontSize: 14, fontWeight: '600', color: '#333' },
  total: { marginTop: 5, fontWeight: "700", fontSize: 18, textAlign: 'center', paddingVertical: 10, marginBottom: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#eee' },
  listContainer: { flex: 1, marginTop: 10 },
  card: { padding: 12, marginVertical: 6, borderRadius: 8, borderLeftWidth: 4, borderLeftColor: '#3949ab', backgroundColor: "#fff", shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5, borderBottomWidth: 1, borderBottomColor: '#eee', paddingBottom: 5 },
  stockName: { fontSize: 16, fontWeight: "700", color: '#1a237e' },
  dateTextDetail: { fontSize: 12, color: '#888' },
  cardContent: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  detailLabel: { fontSize: 14, color: '#666' },
  detailValue: { fontSize: 14, fontWeight: '600', color: '#333' },
  emptyContainer: { alignItems: 'center', marginTop: 50, padding: 20, backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#eee' },
  emptyText: { textAlign: "center", marginTop: 10, fontSize: 16, color: "#888" },
  saleDetailsContainer: { marginTop: 8, padding: 8, backgroundColor: '#f0f4ff', borderRadius: 6 },
  saleDetailRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  saleDetailText: { fontSize: 12, color: '#1a237e' },
});
