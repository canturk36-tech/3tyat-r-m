import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Dimensions } from "react-native";
import Icon from "react-native-vector-icons/MaterialCommunityIcons";
import { LinearGradient } from "expo-linear-gradient";

const screenWidth = Dimensions.get("window").width;

export default function HomeScreen({ navigation }) {
  return (
    <LinearGradient colors={["#1a237e", "#3949ab"]} style={styles.container}>
      {/* Şık Başlık Alanı */}
      <View style={styles.header}>
        <Icon name="chart-areaspline" size={60} color="#fff" style={styles.headerIcon} />
        <Text style={styles.headerTitle}>3T YATIRIM VE DANIŞMANLIK</Text>
        <Text style={styles.headerSubtitle}>AL/SAT Candır Can.</Text>
      </View>

      {/* Modern Buton Kartları */}
      <View style={styles.buttonContainer}>
        <TouchableOpacity
          style={styles.buttonCard}
          onPress={() => navigation.navigate("Hisse")}
        >
          <View style={[styles.iconContainer, { backgroundColor: '#FFD600' }]}>
            <Icon name="chart-line" size={30} color="#000" />
          </View>
          <Text style={styles.buttonLabel}>TEKNİK</Text>
          <Text style={styles.buttonDescription}>Detaylı teknik analiz</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.buttonCard}
          onPress={() => navigation.navigate("Portföy")}
        >
          <View style={[styles.iconContainer, { backgroundColor: '#D32F2F' }]}>
            <Icon name="file-chart" size={30} color="#fff" />
          </View>
          <Text style={styles.buttonLabel}>TEMEL</Text>
          <Text style={styles.buttonDescription}>Portföy ve temel veriler</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.buttonCard}
          onPress={() => navigation.navigate("Rapor")}
        >
          <View style={[styles.iconContainer, { backgroundColor: '#212121' }]}>
            <Icon name="lightbulb-on" size={30} color="#FFD600" />
          </View>
          <Text style={styles.buttonLabel}>TECRÜBE</Text>
          <Text style={styles.buttonDescription}>Rapor ve özetler</Text>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
  },
  header: {
    width: screenWidth,
    paddingVertical: 50,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  headerIcon: {
    marginBottom: 10,
    opacity: 0.9,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#fff",
    textAlign: "center",
    marginBottom: 5,
  },
  headerSubtitle: {
    fontSize: 16,
    color: "rgba(255, 255, 255, 0.7)",
    textAlign: "center",
  },
  buttonContainer: {
    width: "100%",
    paddingHorizontal: 20,
    marginTop: 20,
  },
  buttonCard: {
    backgroundColor: "#fff",
    borderRadius: 15,
    padding: 20,
    marginVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  buttonLabel: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#1a237e",
  },
  buttonDescription: {
    fontSize: 14,
    color: "#888",
    marginTop: 4,
  },
});