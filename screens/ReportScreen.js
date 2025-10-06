import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Button,
  Alert,
  Dimensions,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { PieChart } from "react-native-chart-kit";
import { useFocusEffect } from "@react-navigation/native";
import { format, parse } from "date-fns";
import { tr } from "date-fns/locale";
import DateTimePicker from "@react-native-community/datetimepicker";

const formatCurrency = (value) =>
  new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    minimumFractionDigits: 2,
  }).format(value);

const screenWidth = Dimensions.get("window").width;

const parseDateSafely = (dateString) => {
  if (!dateString) return new Date(NaN);
  try {
    const parsed = parse(dateString, 'dd/MM/yyyy', new Date());
    if (!isNaN(parsed.getTime())) return parsed;
    const fallback = new Date(dateString);
    if (!isNaN(fallback.getTime())) return fallback;
    return new Date(NaN);
  } catch {
    return new Date(NaN);
  }
};

export default function ReportScreen({ navigation }) {
  const [portfoy, setPortfoy] = useState([]);
  const [livePrices, setLivePrices] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [startDate, setStartDate] = useState(new Date(new Date().getFullYear(), 0, 1));
  const [endDate, setEndDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState(null);

  const fetchLivePrices = async (symbols) => {
    const newPrices = {};
    for (const symbol of symbols) {
      const fullSymbol = `${symbol.toUpperCase()}.IS`;
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${fullSymbol}`;
        const response = await fetch(url);
        const data = await response.json();
        if (data?.chart?.result?.[0]?.meta?.regularMarketPrice) {
          const livePrice = data.chart.result[0].meta.regularMarketPrice;
          newPrices[symbol] = livePrice;
        }
      } catch (e) {
        console.log(`Fiyat çekme hatası (${symbol}):`, e);
      }
    }
    setLivePrices(newPrices);
  };

  const load = async () => {
    setIsLoading(true);
    try {
      const raw = await AsyncStorage.getItem("portfoy");
      const list = raw ? JSON.parse(raw) : [];
      setPortfoy(list);
      const uniqueSymbols = [...new Set(list.map((item) => item.symbol))];
      await fetchLivePrices(uniqueSymbols);
    } catch (e) {
      console.log("Hata:", e);
      Alert.alert("Hata", "Portföy verisi yüklenirken bir sorun oluştu.");
    } finally {
      setIsLoading(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      load();
    }, [])
  );

  const showDatepicker = (mode) => {
    setPickerMode(mode);
    setShowPicker(true);
  };

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);
    if (event.type === 'set' && selectedDate) {
      if (pickerMode === 'start') {
        setStartDate(new Date(selectedDate.setHours(0,0,0,0)));
        if (selectedDate > endDate) setEndDate(new Date(selectedDate.setHours(23,59,59,999)));
      } else {
        setEndDate(new Date(selectedDate.setHours(23,59,59,999)));
        if (selectedDate < startDate) setStartDate(new Date(selectedDate.setHours(0,0,0,0)));
      }
    }
  };

  const calculateProfits = () => {
    let totalProfit = 0;
    let totalCost = 0;
    let dailyProfit = 0;
    let monthlyProfit = 0;
    let yearlyProfit = 0;

    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const firstDayOfYear = new Date(today.getFullYear(), 0, 1);

    const groupedTransactions = portfoy.reduce((acc, curr) => {
      acc[curr.symbol] = acc[curr.symbol] || [];
      acc[curr.symbol].push(curr);
      return acc;
    }, {});

    for (const symbol in groupedTransactions) {
      const trades = groupedTransactions[symbol]
        .sort((a,b) => parseDateSafely(a.date).getTime() - parseDateSafely(b.date).getTime())
        .filter(p => {
          const d = parseDateSafely(p.date);
          return d >= startDate && d <= endDate;
        });

      let totalBuyLot = 0;
      let totalBuyCost = 0;
      let realizedProfit = 0;

      trades.forEach(p => {
        const tradeDate = parseDateSafely(p.date);
        if (isNaN(tradeDate.getTime())) return;

        if (p.buy !== null && p.buy > 0) {
          totalBuyLot += p.lot;
          totalBuyCost += p.buy * p.lot;
        } else if (p.sell !== null && p.sell > 0) {
          let remainingLot = p.lot;
          while (remainingLot > 0 && totalBuyLot > 0) {
            const lotUsed = Math.min(remainingLot, totalBuyLot);
            const avgCost = totalBuyCost / totalBuyLot;
            const profit = (p.sell - avgCost) * lotUsed;
            realizedProfit += profit;
            remainingLot -= lotUsed;
            totalBuyLot -= lotUsed;
            totalBuyCost -= avgCost * lotUsed;
          }

          if (tradeDate >= todayStart) dailyProfit += realizedProfit;
          if (tradeDate >= firstDayOfMonth) monthlyProfit += realizedProfit;
          if (tradeDate >= firstDayOfYear) yearlyProfit += realizedProfit;
        }
      });

      if (totalBuyLot > 0) {
        const livePrice = livePrices[symbol] || 0;
        const unrealized = livePrice > 0 ? (livePrice * totalBuyLot) - totalBuyCost : 0;
        totalProfit += realizedProfit + unrealized;
        totalCost += totalBuyCost;
      } else {
        totalProfit += realizedProfit;
      }
    }

    const totalProfitPercentage = totalCost > 0 ? ((totalProfit / totalCost) * 100).toFixed(2) : 0;
    return { totalProfit, totalProfitPercentage, dailyProfit, monthlyProfit, yearlyProfit, groupedTransactions };
  };

  const { totalProfit, totalProfitPercentage, dailyProfit, monthlyProfit, yearlyProfit, groupedTransactions } = calculateProfits();

  const chartData = Object.keys(groupedTransactions)
    .map(symbol => {
      let profit = 0;
      let totalLot = 0;
      let totalCost = 0;

      const trades = groupedTransactions[symbol]
        .sort((a,b) => parseDateSafely(a.date).getTime() - parseDateSafely(b.date).getTime())
        .filter(p => {
          const d = parseDateSafely(p.date);
          return d >= startDate && d <= endDate;
        });

      trades.forEach(p => {
        if (p.buy) {
          totalLot += p.lot;
          totalCost += p.buy * p.lot;
        } else if (p.sell) {
          let remainingLot = p.lot;
          while (remainingLot > 0 && totalLot > 0) {
            const usedLot = Math.min(remainingLot, totalLot);
            const avgCost = totalCost / totalLot;
            profit += (p.sell - avgCost) * usedLot;
            remainingLot -= usedLot;
            totalLot -= usedLot;
            totalCost -= avgCost * usedLot;
          }
        }
      });

      if (totalLot > 0) {
        const livePrice = livePrices[symbol] || 0;
        profit += livePrice > 0 ? (livePrice * totalLot) - totalCost : 0;
      }

      return {
        name: symbol,
        profit,
        color: profit >= 0 ? "#4CAF50" : "#E53935",
        legendFontColor: "#333",
        legendFontSize: 12,
        population: Math.abs(profit) + 0.01,
      };
    })
    .filter(d => d.profit !== 0);

  const exportCSV = async () => {
    if (portfoy.length === 0) {
      Alert.alert("Uyarı", "Portföy boş, CSV oluşturulamadı.");
      return;
    }

    const header = "Hisse,İşlem,Fiyat,Lot,Tarih,Kar/Zarar\n";
    let csvRows = [];

    for (const symbol in groupedTransactions) {
      let totalLot = 0;
      let totalCost = 0;
      const trades = groupedTransactions[symbol]
        .sort((a,b) => parseDateSafely(a.date).getTime() - parseDateSafely(b.date).getTime())
        .filter(p => {
          const d = parseDateSafely(p.date);
          return d >= startDate && d <= endDate;
        });

      trades.forEach(p => {
        const isBuy = p.buy !== null && p.buy > 0;
        const transactionType = isBuy ? "Alış" : "Satış";
        let profit = 0;
        let effectivePrice = isBuy ? p.buy : p.sell;

        if (isBuy) {
          totalLot += p.lot;
          totalCost += p.buy * p.lot;
        } else {
          let remainingLot = p.lot;
          while (remainingLot > 0 && totalLot > 0) {
            const lotUsed = Math.min(remainingLot, totalLot);
            const avgCost = totalCost / totalLot;
            profit += (p.sell - avgCost) * lotUsed;
            remainingLot -= lotUsed;
            totalLot -= lotUsed;
            totalCost -= avgCost * lotUsed;
          }
        }

        const tradeDate = parseDateSafely(p.date);
        const displayDate = isNaN(tradeDate.getTime()) ? 'Bilinmiyor' : format(tradeDate, 'dd/MM/yyyy', { locale: tr });
        csvRows.push(`${p.name},${transactionType},${effectivePrice},${p.lot},${displayDate},${profit.toFixed(2)}`);
      });
    }

    const csvContent = header + csvRows.join("\n");
    const fileUri = FileSystem.documentDirectory + "rapor.csv";
    try {
      await FileSystem.writeAsStringAsync(fileUri, csvContent, { encoding: FileSystem.EncodingType.UTF8 });
      await Sharing.shareAsync(fileUri);
    } catch (error) {
      Alert.alert("Hata", "CSV paylaşımında sorun oluştu.");
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1a237e" />
        <Text style={{ marginTop: 10 }}>Rapor verileri yükleniyor...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>📑 Rapor Ekranı</Text>

      {/* Tarih Seçici */}
      <View style={styles.datePickerContainer}>
        <View style={styles.dateSelector}>
          <Text style={styles.dateLabel}>BAŞLANGIÇ:</Text>
          <TouchableOpacity onPress={() => showDatepicker('start')} style={styles.dateInput}>
            <Text>{format(startDate, "dd/MM/yyyy")}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.dateSelector}>
          <Text style={styles.dateLabel}>BİTİŞ:</Text>
          <TouchableOpacity onPress={() => showDatepicker('end')} style={styles.dateInput}>
            <Text>{format(endDate, "dd/MM/yyyy")}</Text>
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

      {/* Genel Özet */}
      <View style={styles.summaryCard}>
        <Text style={styles.summaryTitle}>Genel Portföy Özeti</Text>
        <Text style={styles.summaryText}>
          Toplam Kar/Zarar: <Text style={{color: totalProfit>=0 ? "#4CAF50":"#E53935", fontWeight:'bold'}}>{formatCurrency(totalProfit)}</Text>
        </Text>
        <Text style={styles.summaryText}>
          Yüzde Kar/Zarar: <Text style={{color: totalProfit>=0 ? "#4CAF50":"#E53935", fontWeight:'bold'}}>%{totalProfitPercentage}</Text>
        </Text>
        <Text style={styles.summaryText}>Günlük Kar/Zarar: {formatCurrency(dailyProfit)}</Text>
        <Text style={styles.summaryText}>Aylık Kar/Zarar: {formatCurrency(monthlyProfit)}</Text>
        <Text style={styles.summaryText}>Yıllık Kar/Zarar: {formatCurrency(yearlyProfit)}</Text>
      </View>

      {/* Grafik */}
      {chartData.length>0 ? (
        <View style={styles.chartContainer}>
          <Text style={styles.chartTitle}>Hisse Başına Kar/Zarar Dağılımı</Text>
          <PieChart
            data={chartData}
            width={screenWidth - 32}
            height={220}
            chartConfig={{
              backgroundColor: "#fff",
              backgroundGradientFrom: "#fff",
              backgroundGradientTo: "#f3f6fb",
              color: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
            }}
            accessor="population"
            backgroundColor="transparent"
            paddingLeft="15"
            absolute
          />
        </View>
      ) : (
        <Text style={styles.empty}>Henüz yeterli veri yok.</Text>
      )}

      {/* İşlem Listesi */}
      <Text style={styles.listTitle}>Tüm İşlem Geçmişi</Text>
      <View>
        {portfoy.map((item, index)=>{
          const isBuy = item.buy !== null && item.buy>0;
          const displayPrice = isBuy ? item.buy : item.sell;
          const cardBorderColor = isBuy ? "#4CAF50" : "#E53935";
          const tradeDate = parseDateSafely(item.date);
          const displayDate = isNaN(tradeDate.getTime()) ? 'Bilinmiyor' : format(tradeDate, "dd/MM/yyyy",{locale:tr});
          return (
            <View style={[styles.card,{borderLeftColor: cardBorderColor,borderLeftWidth:4}]} key={item.id||index}>
              <Text style={styles.cardName}>{item.name}</Text>
              <Text>İşlem Türü: <Text style={{fontWeight:'bold', color:cardBorderColor}}>{isBuy?"Alış":"Satış"}</Text></Text>
              <Text>Fiyat: {formatCurrency(displayPrice)} | Lot: {item.lot}</Text>
              <Text style={styles.cardDate}>Tarih: {displayDate}</Text>
            </View>
          )
        })}
      </View>

      <View style={styles.buttonContainer}>
        <Button title="📂 CSV Dışa Aktar" onPress={exportCSV} color="#1a237e" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:{flex:1, padding:16, backgroundColor:'#f3f6fb'},
  loadingContainer:{flex:1, justifyContent:'center', alignItems:'center', backgroundColor:'#f3f6fb'},
  title:{fontSize:24, fontWeight:'bold', textAlign:'center', marginBottom:20},
  summaryCard:{backgroundColor:'#fff', padding:20, borderRadius:12, marginBottom:20, borderWidth:1, borderColor:'#e6eef9', shadowColor:'#000', shadowOpacity:0.05, shadowRadius:5, elevation:3},
  summaryTitle:{fontSize:18,fontWeight:'bold', marginBottom:10},
  summaryText:{fontSize:14, marginBottom:5},
  chartContainer:{backgroundColor:'#fff', borderRadius:12, paddingVertical:10, marginBottom:20, borderWidth:1,borderColor:'#e6eef9', alignItems:'center', shadowColor:'#000', shadowOpacity:0.05, shadowRadius:5, elevation:3},
  chartTitle:{fontSize:16,fontWeight:'bold', marginBottom:10},
  listTitle:{fontSize:18,fontWeight:'bold', marginBottom:10, marginTop:10},
  card:{padding:12, marginBottom:8, borderRadius:8, backgroundColor:'#fff', borderWidth:1, borderColor:'#ddd'},
  cardName:{fontSize:16,fontWeight:'700', marginBottom:4},
  cardDate:{fontSize:12, color:'#888', marginTop:4},
  buttonContainer:{marginTop:20, marginBottom:40},
  empty:{marginVertical:20, textAlign:'center', color:'#888'},
  datePickerContainer:{flexDirection:'row', justifyContent:'space-around', marginBottom:20},
  dateSelector:{alignItems:'center', width:'45%'},
  dateLabel:{marginBottom:5, fontWeight:'500', fontSize:13, color:'#1a237e'},
  dateInput:{backgroundColor:'#fff', padding:10, borderRadius:8, borderWidth:1, borderColor:'#ddd', alignItems:'center'}
});
