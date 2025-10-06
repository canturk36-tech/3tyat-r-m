import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Alert,
  Dimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialCommunityIcons";
import { LinearGradient } from "expo-linear-gradient";
import { BarChart } from "react-native-chart-kit";

const formatCurrency = (value) =>
  new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    minimumFractionDigits: 2,
  }).format(value);

const screenWidth = Dimensions.get("window").width;

// --- Yardımcı Fonksiyonlar (Aynı Bırakıldı) ---

const fetchBISTData = async () => {
  try {
    const url = "https://query1.finance.yahoo.com/v8/finance/chart/XU100.IS";
    const response = await fetch(url);
    const data = await response.json();

    if (data && data.chart && data.chart.result && data.chart.result[0]) {
      const result = data.chart.result[0];
      const currentPrice = result.meta.regularMarketPrice;
      const previousClose = result.meta.chartPreviousClose;
      const change = currentPrice - previousClose;
      const changePercent = (change / previousClose) * 100;

      return {
        index: currentPrice.toFixed(2),
        change: change.toFixed(2),
        changePercent: changePercent.toFixed(2),
      };
    }
  } catch (e) {
    console.log("BIST verisi çekme hatası:", e);
  }
  return null;
};

const fetchLivePrices = async (symbols) => {
  const prices = {};
  const promises = symbols.map(async (symbol) => {
    const fullSymbol = `${symbol.toUpperCase()}.IS`;
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${fullSymbol}`;
      const response = await fetch(url);
      const data = await response.json();
      if (data?.chart?.result?.[0]?.meta?.regularMarketPrice) {
        prices[symbol] = data.chart.result[0].meta.regularMarketPrice;
      }
    } catch (e) {
      console.log(`Fiyat çekme hatası (${symbol}):`, e);
    }
  });
  await Promise.all(promises);
  return prices;
};

// --- GÜNCELLENMİŞ PORTFÖY ÖZETİ HESAPLAMA FONKSİYONU ---

const getPortfolioSummary = (list, livePrices) => {
  const portfolio = {};
  const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
  const firstDayOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const firstDayOfYear = new Date(new Date().getFullYear(), 0, 1).getTime();

  list.forEach((item) => {
    if (!portfolio[item.symbol]) {
      portfolio[item.symbol] = {
        symbol: item.symbol,
        name: item.name,
        totalLot: 0,
        totalCost: 0,
        realizedProfit: 0,
        dailyRealized: 0, // Günlük gerçekleşen kâr
        monthlyRealized: 0, // Aylık gerçekleşen kâr
        yearlyRealized: 0, // Yıllık gerçekleşen kâr
      };
    }
    
    const stock = portfolio[item.symbol];
    const tradeDate = new Date(item.date).getTime();

    if (item.buy !== null) {
      stock.totalLot += item.lot;
      stock.totalCost += item.buy * item.lot;
    } else if (item.sell !== null) {
      const avgCostPerLot = stock.totalLot > 0 ? stock.totalCost / stock.totalLot : 0;
      const profit = (item.sell - avgCostPerLot) * item.lot;
      
      stock.realizedProfit += profit;
      
      // Satış kârını tarihsel olarak kaydet
      if (tradeDate >= today) stock.dailyRealized += profit;
      if (tradeDate >= firstDayOfMonth) stock.monthlyRealized += profit;
      if (tradeDate >= firstDayOfYear) stock.yearlyRealized += profit;
      
      // Maliyeti ve lotu güncelle
      if (stock.totalLot >= item.lot) {
        stock.totalCost -= avgCostPerLot * item.lot;
        stock.totalLot -= item.lot;
      } else {
        // Bu durum anormaldir, ancak veriyi sıfırlayarak portföyü temiz tutarız
        stock.totalLot = 0;
        stock.totalCost = 0;
      }
    }
  });

  // Nihai Özet ve Kâr/Zarar Hesaplaması
  const summary = Object.values(portfolio).map((stock) => {
    const avgCost = stock.totalLot > 0 ? stock.totalCost / stock.totalLot : 0;
    const currentPrice = livePrices[stock.symbol] || avgCost;
    
    // Açık Pozisyon Kâr/Zararı (Unrealized Profit)
    const unrealizedProfit = stock.totalLot > 0 ? (currentPrice * stock.totalLot) - stock.totalCost : 0;
    
    // Toplam Genel Kâr (Gerçekleşen + Gerçekleşmeyen)
    const totalProfit = stock.realizedProfit + unrealizedProfit;
    
    return {
      ...stock,
      averageCost: avgCost,
      currentPrice,
      unrealizedProfit, // Yeni eklenen alan
      totalProfit,
      isProfit: totalProfit >= 0,
    };
  });
  
  // Toplam kâr/zarar değerlerini hesapla
  const totalDailyRealized = summary.reduce((sum, stock) => sum + stock.dailyRealized, 0);
  const totalMonthlyRealized = summary.reduce((sum, stock) => sum + stock.monthlyRealized, 0);
  const totalYearlyRealized = summary.reduce((sum, stock) => sum + stock.yearlyRealized, 0);
  const totalProfit = summary.reduce((sum, stock) => sum + stock.totalProfit, 0);
  
  // Görüntülenecek kâr/zarar değerleri: Gerçekleşen Kâr (Kartlar için) + Toplam Kâr (Genel Kart için)
  return {
    summary,
    totalDailyProfit: totalDailyRealized,
    totalMonthlyProfit: totalMonthlyRealized,
    totalYearlyProfit: totalYearlyRealized,
    totalProfit: totalProfit,
  };
};

// --- SummaryScreen Componenti ---

export default function SummaryScreen() {
  const [list, setList] = useState([]);
  const [livePrices, setLivePrices] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [bistData, setBistData] = useState(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const raw = await AsyncStorage.getItem("portfoy");
      const savedList = raw ? JSON.parse(raw) : [];
      // Tarihe göre sıralama (en eskiden en yeniye)
      const sortedList = savedList.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      const sanitizedList = sortedList.filter(item => item && item.symbol);
      
      const symbols = [...new Set(sanitizedList.map((item) => item.symbol))];
      const prices = await fetchLivePrices(symbols);
      setLivePrices(prices);
      setList(sanitizedList);
      
      const bist = await fetchBISTData();
      setBistData(bist);
    } catch (e) {
      console.log("Hata:", e);
      Alert.alert("Hata", "Veri yüklenirken bir sorun oluştu.");
    } finally {
      setIsLoading(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadData();
    }, [])
  );
  
  const { totalDailyProfit, totalMonthlyProfit, totalYearlyProfit, totalProfit } = getPortfolioSummary(list, livePrices);
  const isTotalPositive = totalProfit >= 0;

  // Grafiği düzgün göstermek için, eğer tüm değerler sıfırsa bir başlangıç değeri verilir.
  const chartData = {
    labels: ["Günlük", "Aylık", "Yıllık", "Toplam"],
    datasets: [
      {
        data: [
          totalDailyProfit || 0,
          totalMonthlyProfit || 0,
          totalYearlyProfit || 0,
          totalProfit || 0,
        ],
        colors: [
          (opacity = 1) => (totalDailyProfit >= 0 ? `rgba(76, 175, 80, ${opacity})` : `rgba(229, 57, 53, ${opacity})`),
          (opacity = 1) => (totalMonthlyProfit >= 0 ? `rgba(76, 175, 80, ${opacity})` : `rgba(229, 57, 53, ${opacity})`),
          (opacity = 1) => (totalYearlyProfit >= 0 ? `rgba(76, 175, 80, ${opacity})` : `rgba(229, 57, 53, ${opacity})`),
          (opacity = 1) => (totalProfit >= 0 ? `rgba(76, 175, 80, ${opacity})` : `rgba(229, 57, 53, ${opacity})`),
        ],
      },
    ],
  };

  if (isLoading) {
    return (
      <LinearGradient colors={['#1a237e', '#3949ab']} style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.loadingText}>Veriler yükleniyor...</Text>
      </LinearGradient>
    );
  }
  
  const isPortfoyEmpty = list.length === 0;

  return (
    <LinearGradient colors={['#1a237e', '#3949ab']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>📊 Portföy Analizi</Text>

        {bistData && (
          <View style={styles.bistCard}>
            <Text style={styles.bistTitle}>BIST 100 Endeksi</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 5 }}>
              <Text style={styles.bistValue}>{bistData.index}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Icon
                  name={parseFloat(bistData.change) >= 0 ? "arrow-up-circle-outline" : "arrow-down-circle-outline"}
                  size={20}
                  color={parseFloat(bistData.change) >= 0 ? "#4CAF50" : "#E53935"}
                />
                <Text style={[styles.bistChange, { color: parseFloat(bistData.change) >= 0 ? "#4CAF50" : "#E53935", marginLeft: 5 }]}>
                  {bistData.change} ({bistData.changePercent}%)
                </Text>
              </View>
            </View>
          </View>
        )}

        <LinearGradient
            colors={isTotalPositive ? ["#4CAF50", "#66BB6A"] : ["#E53935", "#FF5252"]}
            style={styles.totalProfitCard}
        >
          <Text style={styles.totalProfitTitle}>Genel Kâr/Zarar</Text>
          <Text style={styles.totalProfitValue}>{formatCurrency(totalProfit)}</Text>
        </LinearGradient>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Icon name="calendar-today" size={24} color="#1a237e" />
            <Text style={styles.statLabel}>Günlük</Text>
            <Text style={[styles.statValue, { color: totalDailyProfit >= 0 ? "#4CAF50" : "#E53935" }]}>
              {formatCurrency(totalDailyProfit)}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="calendar-month" size={24} color="#1a237e" />
            <Text style={styles.statLabel}>Aylık</Text>
            <Text style={[styles.statValue, { color: totalMonthlyProfit >= 0 ? "#4CAF50" : "#E53935" }]}>
              {formatCurrency(totalMonthlyProfit)}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="calendar-text-outline" size={24} color="#1a237e" />
            <Text style={styles.statLabel}>Yıllık</Text>
            <Text style={[styles.statValue, { color: totalYearlyProfit >= 0 ? "#4CAF50" : "#E53935" }]}>
              {formatCurrency(totalYearlyProfit)}
            </Text>
          </View>
        </View>

        {!isPortfoyEmpty && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Kar/Zarar Grafiği</Text>
            <BarChart
              data={chartData}
              width={screenWidth - 64}
              height={220}
              yAxisLabel="₺"
              chartConfig={{
                backgroundColor: '#fff',
                backgroundGradientFrom: '#fff',
                backgroundGradientTo: '#fff',
                decimalPlaces: 2,
                color: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
                labelColor: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
                style: {
                  borderRadius: 16,
                },
              }}
              withCustomBarColorFromData={true}
              fromZero={true}
              flatColor={true}
              style={{
                marginVertical: 8,
                borderRadius: 16,
              }}
              withHorizontalLabels={false}
              showValuesOnTopOfBars={true}
            />
          </View>
        )}

        {isPortfoyEmpty && (
          <Text style={styles.emptyText}>Henüz portföy verisi bulunmuyor. Yeni hisse senedi ekleyin.</Text>
        )}
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 10, color: '#fff' },
  container: { flexGrow: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: "bold", textAlign: "center", marginBottom: 20, color: "#fff" },
  bistCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
  },
  bistTitle: { fontSize: 16, fontWeight: 'bold', color: '#1a237e' },
  bistValue: { fontSize: 28, fontWeight: 'bold', color: '#1a237e' },
  bistChange: { fontSize: 16, fontWeight: 'bold' },
  totalProfitCard: {
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5,
  },
  totalProfitTitle: { fontSize: 18, fontWeight: 'bold', color: 'white' },
  totalProfitValue: { fontSize: 36, fontWeight: 'bold', color: 'white', marginTop: 5 },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
    flexWrap: 'wrap',
  },
  statCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    width: '31%',
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
  },
  statLabel: { fontSize: 12, color: '#555', marginTop: 5 },
  statValue: { fontSize: 14, fontWeight: 'bold', marginTop: 2 },
  chartCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginTop: 10,
    marginBottom: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
  },
  chartTitle: { fontSize: 18, fontWeight: "bold", color: "#1a237e", marginBottom: 10, textAlign: 'center' },
  emptyText: { textAlign: "center", marginTop: 50, fontSize: 16, color: "#fff" },
});