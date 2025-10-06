import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

// --- Yardımcı Fonksiyonlar ---
const formatCurrency = (value) => {
  const safeValue = (value === null || value === undefined || isNaN(value)) ? 0 : value;

  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    minimumFractionDigits: 2,
  }).format(safeValue);
};

// Sembol bazında canlı fiyat çeken fonksiyon
const fetchLivePrices = async (symbols) => {
  const prices = {};
  const promises = symbols.map(async (symbol) => {
    const fullSymbol = `${symbol.toUpperCase()}.IS`;
    try {
      // Yahoo Finance'dan anlık fiyatı, önceki kapanışı ve fiyat/lot verilerini çekme
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${fullSymbol}?interval=1d&range=1d`;
      const response = await fetch(url);
      const data = await response.json();
      
      const result = data?.chart?.result?.[0];

      if (result?.meta?.regularMarketPrice && result?.meta?.chartPreviousClose) {
        const currentPrice = result.meta.regularMarketPrice;
        const previousClose = result.meta.chartPreviousClose;
        const change = currentPrice - previousClose;

        prices[symbol] = {
          currentPrice: currentPrice,
          dailyChange: change, // Günlük fark (₺)
        };
      }
    } catch (e) {
      console.log(`Fiyat çekme hatası (${symbol}):`, e.message);
    }
  });
  await Promise.all(promises);
  return prices;
};

// Bu fonksiyon kaldırıldı, çünkü performans verisini artık canlı fiyattan hesaplayacağız.
/* const fetchPerformances = async (symbols) => { ... }; */


export default function PortfolioList({ navigation }) {
  const [list, setList] = useState([]);
  const [livePrices, setLivePrices] = useState({});
  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const raw = await AsyncStorage.getItem("portfoy");
      const savedList = raw ? JSON.parse(raw) : [];

      // İşlemlerin tarih sırasına göre işlenmesi için sıralama
      const sortedList = savedList.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      const sanitizedList = sortedList
        .filter(item => item && item.symbol)
        .map(item => ({ ...item, symbol: item.symbol.toUpperCase() }));

      const symbols = [...new Set(sanitizedList.map(item => item.symbol))];

      // Sadece canlı fiyatları değil, günlük değişimi de çeker
      const prices = await fetchLivePrices(symbols);
      setLivePrices(prices);

      // setPerformances kaldırıldı

      setList(sanitizedList);
    } catch (e) {
      console.log(e);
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

  const navigateToHistory = (symbol) => {
    navigation.navigate("Geçmiş", { 
      screen: "Tarih",
      params: { symbol } 
    });
  };

  const clearData = async () => {
    // ... (clearData fonksiyonu aynı kaldı)
    Alert.alert(
      "Verileri Temizle",
      "Tüm portföy verilerini silmek istediğinizden emin misiniz?",
      [
        { text: "İptal", style: "cancel" },
        {
          text: "Sil",
          onPress: async () => {
            try {
              await AsyncStorage.removeItem("portfoy");
              setList([]);
              setLivePrices({});
              // setPerformances({}) kaldırıldı
              Alert.alert("Başarılı", "Tüm veriler temizlendi.");
            } catch (e) {
              console.log(e);
              Alert.alert("Hata", "Veriler temizlenirken bir sorun oluştu.");
            }
          },
        },
      ]
    );
  };

  const removeStock = async (symbol) => {
    // ... (removeStock fonksiyonu aynı kaldı)
    Alert.alert(
      "Emin misiniz?",
      `${symbol} hissesi ile ilgili tüm işlemleri silmek istediğinizden emin misiniz?`,
      [
        { text: "İptal", style: "cancel" },
        {
          text: "Sil",
          style: "destructive",
          onPress: async () => {
            try {
              const raw = await AsyncStorage.getItem("portfoy");
              const savedList = raw ? JSON.parse(raw) : [];
              const updatedList = savedList.filter(item => item.symbol.toUpperCase() !== symbol);
              await AsyncStorage.setItem("portfoy", JSON.stringify(updatedList));
              loadData();
              Alert.alert("Silindi", `${symbol} hissesi portföyden kaldırıldı.`);
            } catch (e) {
              console.log(e);
              Alert.alert("Hata", "Hisse silinirken bir sorun oluştu.");
            }
          },
        },
      ]
    );
  };

  const getPortfolioSummary = () => {
    const portfolio = {};
    list.forEach(item => {
      if (!(item && item.symbol)) return;
      const symbol = item.symbol.toUpperCase();
      // Önceki kısımlar aynı
      // ...
      if (!portfolio[symbol]) {
        portfolio[symbol] = {
          symbol,
          name: item.name || symbol,
          totalLot: 0,
          totalCost: 0,
          realizedProfit: 0,
        };
      }
      
      const stock = portfolio[symbol];
      const lot = Number(item.lot) || 0;
      const buyPrice = Number(item.buy) || 0;
      const sellPrice = Number(item.sell) || 0;

      if (buyPrice > 0) {
        stock.totalCost += buyPrice * lot;
        stock.totalLot += lot;
      } else if (sellPrice > 0) {
        const saleLot = lot;
        if (stock.totalLot > 0) {
          const avgCost = stock.totalCost / stock.totalLot;
          if (stock.totalLot >= saleLot) {
            stock.realizedProfit += (sellPrice - avgCost) * saleLot;
            stock.totalLot -= saleLot;
            stock.totalCost -= avgCost * saleLot;
          } else {
            stock.realizedProfit += sellPrice * saleLot - stock.totalCost;
            stock.totalLot = 0;
            stock.totalCost = 0;
          }
        } else {
          stock.realizedProfit += sellPrice * saleLot;
        }
      }
    });

    return Object.values(portfolio).map(stock => {
      const avgCost = stock.totalLot > 0 ? stock.totalCost / stock.totalLot : 0;
      
      const priceData = livePrices[stock.symbol] || {};
      const livePrice = Number(priceData.currentPrice) || avgCost;
      const dailyChange = Number(priceData.dailyChange) || 0;
      
      const unrealizedProfit = stock.totalLot > 0 ? (livePrice * stock.totalLot - stock.totalCost) : 0;
      const totalProfit = stock.realizedProfit + unrealizedProfit;
      
      // GÜNLÜK K/Z HESAPLAMA: Günlük fiyat değişimi * toplam lot
      const dailyProfit = dailyChange * stock.totalLot;
      
      return {
        ...stock,
        averageCost: avgCost,
        currentPrice: livePrice,
        currentTotalValue: livePrice * stock.totalLot,
        totalProfit,
        dailyProfit, // Yeni eklenen
        isProfit: totalProfit >= 0,
      };
    }).filter(stock => stock.totalLot > 0 || stock.realizedProfit !== 0); // Lot veya Gerçekleşen K/Z varsa göster
  };

  const portfolioSummary = getPortfolioSummary();

  const totalPortfolioValue = portfolioSummary.reduce((sum, s) => sum + s.currentTotalValue, 0);
  const totalPortfolioCost = portfolioSummary.reduce((sum, s) => sum + s.totalCost, 0);
  const totalRealizedProfit = portfolioSummary.reduce((sum, s) => sum + s.realizedProfit, 0);
  const totalUnrealizedProfit = totalPortfolioValue - totalPortfolioCost;
  const totalPortfolioProfit = totalRealizedProfit + totalUnrealizedProfit;
  const totalProfitPercentage = totalPortfolioCost > 0
    ? ((totalPortfolioProfit / totalPortfolioCost) * 100).toFixed(2)
    : "0.00";

  // GÜNCELLENMİŞ TOPLAM PERFORMANS HESAPLAMA
  const totalDailyProfit = portfolioSummary.reduce((sum, s) => sum + s.dailyProfit, 0);
  const totalDailyProfitPercentage = totalPortfolioValue > 0 
    ? ((totalDailyProfit / totalPortfolioValue) * 100).toFixed(2) 
    : "0.00";

  // NOT: Aylık/Yıllık Kâr/Zarar Hesaplaması
  // Bu değerler için derin tarihsel veri gerektiğinden, şimdilik sadece günlük K/Z hesaplanmıştır.
  // Bu değerleri göstermek için yeni performans fonksiyonu yerine, günlük kârı baz alalım.
  const totalMonthlyProfit = "N/A";
  const totalYearlyProfit = "N/A";
  
  if (isLoading) {
    return (
      <LinearGradient colors={["#1a237e", "#3949ab"]} style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.loadingText}>Veriler yükleniyor...</Text>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={["#1a237e", "#3949ab"]} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollViewContent}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Portföyüm</Text>
          <TouchableOpacity onPress={clearData} style={styles.clearButton}>
            <Text style={styles.clearButtonText}>⚠️ Verileri Temizle</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Genel Durum</Text>
          <Text style={styles.summaryText}>Toplam Değer: {formatCurrency(totalPortfolioValue)}</Text>
          <Text style={styles.summaryText}>Toplam Maliyet: {formatCurrency(totalPortfolioCost)}</Text>
          <Text style={styles.summaryText}>Gerçekleşen K/Z: {formatCurrency(totalRealizedProfit)}</Text>
          <Text style={styles.summaryText}>
            Toplam Kâr/Zarar:{" "}
            <Text style={{ color: totalPortfolioProfit >= 0 ? "#4CAF50" : "#FF5252", fontWeight: "bold" }}>
              {formatCurrency(totalPortfolioProfit)} ({totalProfitPercentage}%)
            </Text>
          </Text>
          
          {/* GÜNCELLENMİŞ KART BİLGİLERİ */}
          <Text style={styles.summaryText}>
            Günlük K/Z:{" "}
            <Text style={{ color: totalDailyProfit >= 0 ? "#4CAF50" : "#FF5252", fontWeight: "bold" }}>
              {formatCurrency(totalDailyProfit)} ({totalDailyProfitPercentage}%)
            </Text>
          </Text>
          <Text style={styles.summaryText}>Aylık K/Z: {totalMonthlyProfit}</Text>
          <Text style={styles.summaryText}>Yıllık K/Z: {totalYearlyProfit}</Text>
        </View>

        {portfolioSummary.length > 0 ? (
          portfolioSummary.map((stock, index) => (
            <TouchableOpacity
              key={index}
              style={[
                styles.stockCard,
                { borderLeftColor: stock.isProfit ? "#4CAF50" : "#FF5252" },
              ]}
              onPress={() => navigateToHistory(stock.symbol)}
            >
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.stockSymbol}>{stock.symbol}</Text>
                  <Text style={styles.stockName}>{stock.name}</Text>
                </View>
                <TouchableOpacity onPress={() => removeStock(stock.symbol)} style={styles.deleteIcon}>
                  <Ionicons name="trash-outline" size={20} color="#FF5252" />
                </TouchableOpacity>
              </View>
              <View style={styles.cardContent}>
                <View style={styles.cardDetail}>
                  <Text style={styles.detailText}>Lot:</Text>
                  <Text style={styles.detailValue}>{stock.totalLot}</Text>
                </View>
                <View style={styles.cardDetail}>
                  <Text style={styles.detailText}>Ort. Maliyet:</Text>
                  <Text style={styles.detailValue}>{formatCurrency(stock.averageCost)}</Text>
                </View>
                <View style={styles.cardDetail}>
                  <Text style={styles.detailText}>Güncel Fiyat:</Text>
                  <Text style={styles.detailValue}>{formatCurrency(stock.currentPrice)}</Text>
                </View>
                <View style={styles.cardDetail}>
                  <Text style={styles.detailText}>Kâr/Zarar:</Text>
                  <Text style={[styles.detailValue, { color: stock.isProfit ? "#4CAF50" : "#FF5252" }]}>
                    {formatCurrency(stock.totalProfit)}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyContainer}>
            <Ionicons name="folder-open-outline" size={50} color="#ccc" />
            <Text style={styles.emptyText}>Portföyünüzde henüz hisse senedi bulunmuyor.</Text>
            <Text style={styles.emptyText}>Eklemek için "Hisse" sayfasını kullanın.</Text>
          </View>
        )}
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  // ... (Styles aynı kaldı)
  container: { flex: 1 },
  scrollViewContent: { padding: 16, paddingBottom: 40 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 10, color: "#fff", fontSize: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  headerTitle: { fontSize: 24, fontWeight: "bold", color: "#fff" },
  clearButton: { backgroundColor: "rgba(255, 255, 255, 0.2)", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  clearButtonText: { color: "#fff", fontSize: 12, fontWeight: "bold" },
  summaryCard: { backgroundColor: "rgba(255, 255, 255, 0.1)", padding: 15, borderRadius: 12, marginBottom: 20 },
  summaryTitle: { fontSize: 18, fontWeight: "bold", color: "#fff", marginBottom: 10 },
  summaryText: { fontSize: 14, color: "#ddd", marginBottom: 5 },
  stockCard: { backgroundColor: "rgba(255, 255, 255, 0.1)", padding: 15, borderRadius: 12, marginBottom: 12, borderLeftWidth: 4 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  stockSymbol: { fontSize: 18, fontWeight: "bold", color: "#FFD600", marginRight: 8 },
  stockName: { fontSize: 16, color: "#fff" },
  deleteIcon: { padding: 5 },
  cardContent: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  cardDetail: { flexDirection: 'row', justifyContent: 'space-between', width: '48%', marginBottom: 5 },
  detailText: { fontSize: 12, color: "#bbb" },
  detailValue: { fontSize: 12, color: "#fff", fontWeight: 'bold' },
  emptyContainer: { alignItems: "center", marginTop: 50 },
  emptyText: { fontSize: 16, color: "#ccc", textAlign: "center", marginTop: 10 },
});