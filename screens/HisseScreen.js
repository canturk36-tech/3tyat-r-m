import React, { useState, useEffect, useCallback } from "react";
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  StyleSheet, 
  Alert, 
  ScrollView 
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import uuid from "uuid-random";
import { useFocusEffect } from "@react-navigation/native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { format } from "date-fns";
import { tr } from "date-fns/locale";

// ==========================================================
// 1. YARDIMCI FONKSİYON: Hisse Adı Çekme (API İsteği)
// ==========================================================
const fetchStockName = async (symbol) => {
  if (!symbol) return null;
  const fullSymbol = `${symbol.toUpperCase()}.IS`; 
  
  try {
    // Yahoo Finance API'nin arama ucunu kullanıyoruz
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${fullSymbol}&quotesCount=1`;
    const response = await fetch(url);
    const data = await response.json();

    if (data?.quotes?.[0]?.longname) {
      return data.quotes[0].longname;
    }
    if (data?.quotes?.[0]?.shortname) {
        return data.quotes[0].shortname;
    }
  } catch (e) {
    console.log(`Hisse adı çekme hatası (${symbol}):`, e.message);
  }
  return null;
};
// ==========================================================

export default function HisseScreen({ navigation, route }) {
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [lot, setLot] = useState("");
  const [isBuyMode, setIsBuyMode] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [itemId, setItemId] = useState(null);
    
  // Tarih State'leri
  const [date, setDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);

  const resetForm = () => {
    setSymbol("");
    setName("");
    setPrice("");
    setLot("");
    setIsEditing(false);
    setItemId(null);
    setIsBuyMode(true);
    setDate(new Date());
  };

  // ==========================================================
  // 2. useEffect: Sembol Değişimini Dinleme (Ad Otomasyonu)
  // ==========================================================
  useEffect(() => {
    // 500ms (yarım saniye) bekleme süresi (debounce)
    const timeoutId = setTimeout(async () => {
        
        // Sadece sembol 3 karakter veya daha fazlaysa aramayı başlat
        if (symbol && symbol.length >= 3) {
            const fetchedName = await fetchStockName(symbol);
            
            if (fetchedName) {
                // Ad çekildiyse, name state'ini güncelle
                setName(fetchedName);
            } else {
                // Ad çekilemezse, name alanını boş bırak
                setName(""); 
            }
        } else {
            // Sembol 3 karakterden azsa name'i temizle
            setName("");
        }
    }, 500); 

    // Temizleme fonksiyonu: Kullanıcı hızlı yazarken önceki zamanlayıcıyı iptal et
    return () => clearTimeout(timeoutId); 
  }, [symbol]); // Bu useEffect sadece 'symbol' state'i değiştiğinde çalışır
  // ==========================================================

  useFocusEffect(
    React.useCallback(() => {
      if (route.params?.item) {
        const { item } = route.params;
        setIsEditing(true);
        setItemId(item.id);
        setSymbol(item.symbol || "");
        setName(item.name || "");
        setLot(item.lot?.toString() || "");
        
        // Düzenleme modunda, kayıtlı tarihi yükle
        if (item.date) {
            const parts = item.date.split('/');
            const loadedDate = new Date(parts[2], parts[1] - 1, parts[0]); 
            setDate(loadedDate);
        } else {
            setDate(new Date());
        }

        if (item.buy) {
          setIsBuyMode(true);
          setPrice(item.buy?.toString() || "");
        } else if (item.sell) {
          setIsBuyMode(false);
          setPrice(item.sell?.toString() || "");
        }
      } else {
        resetForm();
      }
    }, [route.params])
  );

  const handleSave = async () => {
    if (!symbol || !price || !lot) {
      Alert.alert("Eksik Bilgi", "Lütfen tüm gerekli alanları doldurun.");
      return;
    }

    try {
      const raw = await AsyncStorage.getItem("portfoy");
      let list = raw ? JSON.parse(raw) : [];
      let message = "";

      const numericPrice = parseFloat(price.replace(",", "."));
      const lotSize = parseInt(lot, 10);
      
      const formattedDate = format(date, "dd/MM/yyyy");

      // Name alanının boş olması durumunda sembolü kullan (yedek)
      const finalName = name || symbol.toUpperCase(); 

      if (isEditing) {
        // --- DÜZENLEME MANTIĞI ---
        list = list.map(item => {
          if (item.id === itemId) {
            return {
              ...item,
              symbol: symbol.toUpperCase(),
              name: finalName,
              lot: lotSize,
              date: formattedDate, 
              buy: isBuyMode ? numericPrice : null,
              sell: !isBuyMode ? numericPrice : null,
            };
          }
          return item;
        });
        message = "Hisse bilgisi başarıyla güncellendi.";
      } else {
        // --- YENİ KAYIT MANTIĞI ---
        const newItem = {
          id: uuid(),
          symbol: symbol.toUpperCase(),
          name: finalName, // Yeni çekilen veya manuel girilen adı kullan
          lot: lotSize,
          date: formattedDate, 
          buy: isBuyMode ? numericPrice : null,
          sell: !isBuyMode ? numericPrice : null,
        };
        list.push(newItem);
        message = `${isBuyMode ? "Alış" : "Satış"} işlemi başarıyla kaydedildi.`;
      }

      await AsyncStorage.setItem("portfoy", JSON.stringify(list));

      navigation.setParams({ item: undefined });

      resetForm();

      Alert.alert("Başarılı", message, [
        {
          text: "Tamam",
          onPress: () => navigation.navigate("Portföy"),
        },
      ]);

    } catch (e) {
      console.log(e);
      Alert.alert("Hata", "Kaydetme sırasında sorun oluştu.");
    }
  };
    
  const showDatepicker = () => {
    setShowPicker(true);
  };

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);
    if (event.type === 'set' && selectedDate) {
      setDate(selectedDate);
    }
  };

  const toggleMode = (mode) => {
    setIsBuyMode(mode);
    setPrice("");
  };

  return (
    <LinearGradient colors={["#1a237e", "#3949ab"]} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>{isEditing ? "Hisse Düzenle" : "➕ Yeni Hisse Ekle"}</Text>

        <View style={styles.card}>
          {/* Alış/Satış Butonları */}
          <View style={styles.modeContainer}>
            <TouchableOpacity
              style={[styles.modeButton, isBuyMode && styles.activeMode]}
              onPress={() => toggleMode(true)}
            >
              <Text style={[styles.modeText, isBuyMode && styles.activeModeText]}>Alış</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeButton, !isBuyMode && styles.activeMode]}
              onPress={() => toggleMode(false)}
            >
              <Text style={[styles.modeText, !isBuyMode && styles.activeModeText]}>Satış</Text>
            </TouchableOpacity>
          </View>
          
          {/* Giriş Alanları */}
          <TextInput
            style={styles.input}
            placeholder="Hisse Sembolü (Örn: THYAO)"
            placeholderTextColor="#aaa"
            value={symbol}
            onChangeText={setSymbol} // -> Bu değişim useEffect'i tetikleyecek!
            autoCapitalize="characters"
          />
          <TextInput
            style={styles.input}
            placeholder="Şirket Adı"
            placeholderTextColor="#aaa"
            value={name} // -> Bu alana ad otomatik dolacak
            onChangeText={setName}
          />
          <TextInput
            style={styles.input}
            placeholder={isBuyMode ? "Alış Fiyatı" : "Satış Fiyatı"}
            placeholderTextColor="#aaa"
            value={price}
            onChangeText={setPrice}
            keyboardType="numeric"
          />
          <TextInput
            style={styles.input}
            placeholder="Lot Sayısı"
            placeholderTextColor="#aaa"
            value={lot}
            onChangeText={setLot}
            keyboardType="numeric"
          />

          {/* İşlem Tarihi Seçimi */}
          <View style={styles.dateSelector}>
            <Text style={styles.dateLabel}>İşlem Tarihi:</Text>
            <TouchableOpacity 
              onPress={showDatepicker} 
              style={styles.dateInput}
            >
              <Text style={styles.dateText}>
                {format(date, "dd MMMM yyyy", { locale: tr })}
              </Text>
            </TouchableOpacity>
          </View>

        </View>
        
        {/* Tarih Seçici */}
        {showPicker && (
          <DateTimePicker
            value={date}
            mode="date"
            display="default"
            onChange={handleDateChange}
            maximumDate={new Date()}
          />
        )}

        {/* Kaydet/Güncelle Butonu */}
        <TouchableOpacity style={styles.button} onPress={handleSave}>
          <LinearGradient colors={["#43a047", "#66bb6a"]} style={styles.buttonGradient}>
            <Text style={styles.buttonText}>{isEditing ? "Güncelle" : "Kaydet"}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: "center", padding: 20 },
  title: { fontSize: 22, fontWeight: "bold", color: "white", textAlign: "center", marginBottom: 20 },
  card: {
    backgroundColor: "rgba(255,255,255,0.1)",
    padding: 15,
    borderRadius: 12,
    marginBottom: 20,
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    color: "white",
  },
  button: { borderRadius: 30, overflow: "hidden", marginTop: 10 },
  buttonGradient: { padding: 15, alignItems: "center", borderRadius: 30 },
  buttonText: { color: "white", fontSize: 18, fontWeight: "bold" },
  modeContainer: {
    flexDirection: "row",
    justifyContent: "center",
    marginBottom: 20,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: 8,
    overflow: "hidden",
  },
  modeButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
  },
  activeMode: {
    backgroundColor: "#FFD600",
  },
  modeText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  activeModeText: {
    color: "#1a237e",
  },
  dateSelector: {
    alignItems: 'center',
    marginBottom: 10,
  },
  dateLabel: { 
    fontSize: 16, 
    fontWeight: '500', 
    marginBottom: 8,
    color: 'white',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  dateInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    width: '70%',
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderWidth: 1,
  },
  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white'
  },
});